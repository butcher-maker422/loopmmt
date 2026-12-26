#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""next-when-answered: send somebody the next one when they've answered the last.

    python3 next-when-answered.py --log LOG [--now DAY] [--within N] [--up-to N] [--away FILE] [--key NAME]
                                  [--held | --people | --json] [QUEUE]

Something of yours asks people to do things: a build that files warnings, a robot that asks for reviews. It sends ten a day
because ten sounded reasonable. After a month there are three hundred open, and everybody has learned to ignore them. This
reads what you've sent and what came of it, and says which of the ones still waiting should go out now.

    # who should hear from us today?
    python3 next-when-answered.py --log sent.jsonl --within 14 waiting.jsonl

    # no more than ten in all: people take turns, so the first ten are a fair ten
    python3 next-when-answered.py --log sent.jsonl --within 14 waiting.jsonl | head -10

THE RULE: everybody may hold one, and one more for each they've answered since the last time they let one go by, up to five.
An ask is let go by when its due day ends and it's still open. Whoever keeps up is sent more, and whoever doesn't is sent
one and no more. If nothing else sends, nobody is ever sent more than one, and two for each they answered, and one for each
you took back.

THE LOG is JSON lines, one for each ask you've sent, with its answer on the same line:
    {"to": "dara", "id": "A1", "sent": "2026-12-01", "due": "2026-12-15", "answered": "2026-12-04"}
Only "to" and "sent" are needed. "withdrawn" stands where "answered" would if you took it back. A day is 2026-12-01 (a time
after it is dropped) or a whole number in any unit you like, and one log uses one kind.

THE QUEUE is JSON lines too, one for each ask that's waiting, oldest first. "to" is who it's for. The rest is yours.

    --now DAY      today, unless you say. An old day gives the answer you'd have had then
    --within N     a due day for any ask that has none: N after it was sent. With neither, it's never let go by
    --up-to N      the most anybody may hold: 5
    --away FILE    who isn't here, a name on each line. They're sent nothing, and nothing of theirs is lost
    --key NAME     what the log and the queue call the person, if it isn't "to"

WHY ONE WAITS, the first of these that's true:
    nobody     it has no name on it                     already    the same "id" is open in the log, or came earlier here
    away       its person isn't here                    answer     its person holds all they may

WHAT COMES OUT: the asks to send, exactly as the queue wrote them, in the order of the turns. --held prints the ones that
wait instead. --people prints a sentence for each person. --json prints one record. The last line on stderr is the count:
    next-when-answered: 4 to send; 36 wait (30 for an answer, 4 for somebody who's away, 2 for a name)

EXIT  0 it could tell, whether or not there's anything to send · 2 bad usage, or a line it can't read

PRINTED EDGE
    next-when-answered counts answers and can't weigh them: somebody who closes everything unread is sent more, and sooner.

It reads those files. It writes nothing, sends nothing, opens no connection and keeps nothing: sending is yours, and so is
the new line in the log. Only the Python standard library.

    python3 next-when-answered.py --selftest    run the built-in checks and exit
"""
import argparse
import collections
import datetime
import itertools
import json
import re
import sys

Ask = collections.namedtuple("Ask", "sent due answered withdrawn", defaults=(None, None, None))
WAITS = {"answer": "for an answer", "away": "for somebody who's away", "nobody": "for a name", "already": "already sent"}


class CannotRun(Exception):
    """There is no honest answer to give, and this says why."""


# ---- the rule --------------------------------------------------------------------------------------------------------
def is_open(ask, now):
    """Is somebody holding it on this day?"""
    return ask.sent <= now and not any(end is not None and end <= now for end in (ask.answered, ask.withdrawn))


def let_go_by(ask, now):
    """Did its due day end with it still open?"""
    return ask.due is not None and ask.due < now and is_open(ask, ask.due)


def may_hold(asks, now, up_to=5):
    """-> how many one person may hold: one, and one for each answered since they last let one go by. ASKS is all theirs."""
    last = max((ask.due for ask in asks if let_go_by(ask, now)), default=None)
    since = sum(ask.answered is not None and ask.answered <= now and (last is None or ask.answered > last) for ask in asks)
    return min(up_to, 1 + since)


def turns(names, room):
    """-> the positions in NAMES that go now, in order. People take turns, one each, in the order each first appears, and
    round again while ROOM(name) lasts. A name of None is nobody's and never goes."""
    lines = {}
    for at, name in enumerate(names):
        if name is not None:
            lines.setdefault(name, []).append(at)
    lines = [line[:max(0, room(name))] for name, line in lines.items()]
    return [at for one_each in itertools.zip_longest(*lines) for at in one_each if at is not None]


# ---- the files -------------------------------------------------------------------------------------------------------
def read_day(said, where):
    """A day as it's written -> a number, and which kind it was."""
    if isinstance(said, int) and not isinstance(said, bool):
        return said, "whole numbers"
    if isinstance(said, str) and re.fullmatch(r"\d{4}-\d\d-\d\d([T ].*)?", said):
        try:
            return datetime.date.fromisoformat(said[:10]).toordinal(), "dates"
        except ValueError:
            pass
    raise CannotRun("%s: %s is no day. One looks like 2026-12-01, or is a whole number" % (where, json.dumps(said)))


def read_name(row, key, where):
    """Who it's for, or None for nobody. 42 and "42" are one person."""
    name = row.get(key)
    if name is None or name == "":
        return None
    if isinstance(name, bool) or not isinstance(name, (str, int)):
        raise CannotRun("%s: %s is no name" % (where, json.dumps(name)))
    return str(name)


def rows_of(text, called):
    """The objects in some JSON lines -> [(line number, the line as it came, the object, how to name it)]."""
    out = []
    for number, line in enumerate(text.split(b"\n"), 1):
        if line.strip():
            where = "%s, line %d" % (called, number)
            try:
                row = json.loads(line)
            except ValueError:
                raise CannotRun("%s isn't JSON. A line that was cut off counts for nobody, so this won't guess" % where) from None
            if not isinstance(row, dict):
                raise CannotRun("%s isn't a JSON object" % where)
            out.append((number, line, row, where))
    return out


def read_ask(row, where, within, kinds):
    """One line of the log -> an Ask, or a refusal."""
    if "sent" not in row:
        raise CannotRun('%s has no "sent". The log is one line for each ask, with its answer on the same line' % where)
    days = {}
    for name in Ask._fields:
        if row.get(name) is not None:
            days[name], kind = read_day(row[name], '%s, "%s"' % (where, name))
            kinds.setdefault(kind, where)
    if "due" not in days and within is not None:
        days["due"] = days["sent"] + within
    for name in ("due", "answered", "withdrawn"):
        if days.get(name, days["sent"]) < days["sent"]:
            raise CannotRun("%s: it's %s before it was sent" % (where, name))
    if "answered" in days and "withdrawn" in days:
        raise CannotRun("%s: it was answered, or you took it back. Not both" % where)
    return Ask(**days)


def read_log(rows, key, within, now):
    """-> ({name: [its asks]}, the ids that are open, now as a number, now as it's written)."""
    kinds, read = {}, []
    for _number, _line, row, where in rows:
        name = read_name(row, key, where)
        if name is None:
            raise CannotRun('%s has no "%s": nobody was sent it' % (where, key))
        read.append((name, read_ask(row, where, within, kinds), row.get("id"), where))
    if now is None:
        if "whole numbers" in kinds:
            raise CannotRun("the log counts in whole numbers, so say which is now: --now N")
        now = datetime.date.today().isoformat()
    today, kind = read_day(now, "--now")
    kinds.setdefault(kind, "--now")
    if len(kinds) > 1:
        raise CannotRun("dates and whole numbers don't mix: %s" % " · ".join("%s has %s" % (where, k) for k, where in sorted(kinds.items())))
    asks, held = {}, {}
    for name, ask, label, where in read:
        asks.setdefault(name, []).append(ask)
        if label is not None and is_open(ask, today):
            label = json.dumps(label, sort_keys=True)
            if label in held:
                raise CannotRun("%s: %s is open already, from %s" % (where, label, held[label]))
            held[label] = where
    return asks, set(held), today, now


def choose(queue, asks, held, away, key, now, up_to):
    """-> ([the queue's rows to send, in order], {line number: why it waits}, {name: how they stand})."""
    wait, names, held = {}, [], set(held)
    people = dict.fromkeys(asks)
    for number, _line, row, where in queue:
        name, label = read_name(row, key, where), row.get("id")
        label = None if label is None else json.dumps(label, sort_keys=True)
        if name is not None:
            people[name] = None
        why = "nobody" if name is None else "already" if label in held else "away" if name in away else None
        if why not in ("nobody", "already") and label is not None:
            held.add(label)
        if why:
            wait[number] = why
        names.append(None if why else name)
    for name in people:
        own = asks.get(name, [])
        most, holds = may_hold(own, now, up_to), sum(is_open(ask, now) for ask in own)
        people[name] = {"may_hold": most, "holds": holds, "room": 0 if name in away else max(0, most - holds),
                        "answered": sum(ask.answered is not None and ask.answered <= now for ask in own),
                        "let_go_by": sum(let_go_by(ask, now) for ask in own), "away": name in away}
    send = [queue[at] for at in turns(names, lambda name: people[name]["room"])]
    sent = {row[0] for row in send}
    wait.update((number, "answer") for number, *_rest in queue if number not in sent and number not in wait)
    return send, wait, people


# ---- the edges -------------------------------------------------------------------------------------------------------
def sentence(name, one):
    room = "away: nothing now" if one["away"] else "room for %d" % one["room"] if one["room"] else "no room"
    return "%s may hold %d and holds %d: %s. %d answered, %d let go by." % (
        name, one["may_hold"], one["holds"], room, one["answered"], one["let_go_by"])


def summary(send, wait):
    counts = collections.Counter(wait.values())
    parts = ", ".join("%d %s" % (counts[why], words) for why, words in WAITS.items() if counts[why])
    return "next-when-answered: %d to send; %d wait%s" % (len(send), len(wait), " (%s)" % parts if parts else "")


def whole(least):
    def read(said):
        if not re.fullmatch(r"\d+", said) or int(said) < least:
            raise argparse.ArgumentTypeError("%s isn't a whole number from %d up" % (said, least))
        return int(said)
    return read


def options(argv):
    ap = argparse.ArgumentParser(prog="next-when-answered", add_help=False, allow_abbrev=False)
    ap.add_argument("--log", required=True); ap.add_argument("--now"); ap.add_argument("--within", type=whole(0))
    ap.add_argument("--up-to", type=whole(1), default=5); ap.add_argument("--away"); ap.add_argument("--key", default="to")
    ap.add_argument("queue", nargs="?", default="-")
    how = ap.add_mutually_exclusive_group()
    for way in ("--held", "--people", "--json"):
        how.add_argument(way, action="store_true")
    return ap.parse_args(argv)


def read_bytes(name):
    if name == "-":
        return sys.stdin.buffer.read()
    with open(name, "rb") as stream:
        return stream.read()


def main(argv):
    if argv == ["--selftest"]:
        return selftest()
    if not argv or argv[0] in ("--help", "-h"):
        print(__doc__.strip())
        return 0 if argv else 2
    asked = options(argv)
    now = int(asked.now) if asked.now and re.fullmatch(r"-?\d+", asked.now) else asked.now
    try:
        if asked.log == "-" == asked.queue:
            raise CannotRun("the log and the queue can't both come from stdin")
        asks, held, today, now = read_log(rows_of(read_bytes(asked.log), "the log"), asked.key, asked.within, now)
        away = set(read_bytes(asked.away).decode("utf-8").splitlines()) - {""} if asked.away else set()
        queue = rows_of(read_bytes(asked.queue), "the queue")
        send, wait, people = choose(queue, asks, held, away, asked.key, today, asked.up_to)
    except (CannotRun, OSError, UnicodeDecodeError) as error:
        print("next-when-answered: %s" % error, file=sys.stderr)
        return 2
    if asked.json:
        out = [json.dumps({"now": now, "people": people, "send": [row[0] for row in send],
                           "wait": [{"line": number, "why": wait[number]} for number in sorted(wait)]},
                          sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()]
    elif asked.people:
        out = [sentence(name, people[name]).encode() for name in sorted(people)]
    elif asked.held:
        out = [row[1] for row in queue if row[0] in wait]
    else:
        out = [row[1] for row in send]
    sys.stdout.buffer.write(b"".join(line + b"\n" for line in out))
    sys.stdout.buffer.flush()
    print(summary(send, wait), file=sys.stderr)
    return 0


def selftest():
    """Every way two asks can go over four days, against the same rule walked a day at a time; then every way one person can
    answer a sender that only ever asks this, against the promise."""
    faults, days = 0, range(4)
    ways = [Ask(sent, due, *ends) for sent in days for due in (None, *range(sent, 4)) for end in (None, *range(sent, 4))
            for ends in ([(None, None)] if end is None else [(end, None), (None, end)])]
    for asks in itertools.chain(((one,) for one in ways), itertools.combinations_with_replacement(ways, 2)):
        for now, up_to in itertools.product(days, (1, 2, 5)):
            level = 1
            for day in range(now + 1):
                level = min(up_to, level + sum(ask.answered == day for ask in asks))
                if day < now and any(ask.due == day and is_open(ask, day) for ask in asks):
                    level = 1
            faults += may_hold(asks, now, up_to) != level
    for does in itertools.product(("answers", "gives back", "nothing"), repeat=7):
        asks = []
        for day, what in enumerate(does):
            asks += [Ask(day, day + 2)] * max(0, may_hold(asks, day) - sum(is_open(ask, day) for ask in asks))
            first = next((at for at, ask in enumerate(asks) if is_open(ask, day)), None)
            if first is not None and what != "nothing":
                asks[first] = asks[first]._replace(**{"answered" if what == "answers" else "withdrawn": day})
        answered, withdrawn = (sum(ask[at] is not None for ask in asks) for at in (2, 3))
        faults += len(asks) > 1 + 2 * answered + withdrawn
    print("SELFTEST %s" % ("GREEN" if not faults else "RED: %d fault(s)" % faults))
    return 1 if faults else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
