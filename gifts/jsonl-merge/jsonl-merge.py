#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""jsonl-merge: two people each changed the same JSON Lines file. Put both changes in, or say exactly which row they disagree on.

    python3 jsonl-merge.py [--key FIELD] [--write] BASE OURS THEIRS

A log or a ledger kept one JSON object to a line grows at the end, so any two people who each add a row have edited "the
same place", and a text merge calls that a conflict. It isn't one. jsonl-merge reads the three files as rows with a name
(the field `id`, or the one you give with --key) and settles them a row at a time:

    added on one side           it's in
    removed on one side         it's out
    changed on one side         the changed row is in
    the same on both sides      it's in, once
    changed two ways            a conflict, and so is a row one side changed and the other removed

As a git merge driver, for every ledger in a repository:

    git config merge.jsonl.driver 'python3 /path/to/jsonl-merge.py --write %O %A %B'
    echo '*.jsonl merge=jsonl' >> .gitattributes

THE ORDER is OURS. A row that is new in THEIRS goes after the row it stood after there, and after anything we added in the
same place, so two ends grown at once come out as ours and then theirs. If THEIRS only moved a row, it stays where ours has it.

A ROW IS NEVER REWRITTEN. Every line that comes out is, byte for byte, a line of one of the files. Two rows are the same row
when they hold the same values, whatever the spacing or the order of the names, and then ours is the one that's kept.

A CONFLICT is written the way git writes one, around that row alone, and everything else is merged:
    <<<<<<< ours
    {"id":"b","v":2}
    ||||||| base
    {"id":"b","v":1}
    =======
    {"id":"b","v":3}
    >>>>>>> theirs
Each is also named on stderr. No side is ever picked for you.

WHAT IT WON'T READ: a line that isn't a JSON object with the key, a key that isn't a word or a number, a name used twice in
one object, the same key on two rows of one file, bytes that aren't UTF-8. It names the file and the line and merges nothing.
With --write it still leaves both whole files in OURS between conflict marks, so that nobody saves one and loses the other.
(When one side didn't change the file at all, the other side's file is the answer, whatever is in it.)

    --write    put the result in OURS, as a git merge driver must; otherwise it goes to stdout
EXIT  0 merged · 1 a conflict is marked in the result · 2 bad usage, or a file it can't read as rows

PRINTED EDGE
    jsonl-merge knows that two changes touched different rows; it does not know whether the two of them together still make
    sense, and it cannot see that one row was renamed into another.

It reads three files and writes one, opens no connection, starts nothing and keeps nothing. Only the Python standard library.

    python3 jsonl-merge.py --selftest    run the built-in checks and exit
"""
import json
import os
import sys
import tempfile

MARKS = ("<<<<<<< ours", "||||||| base", "=======", ">>>>>>> theirs")


class Unreadable(Exception):
    """This file is no table of rows, so nothing about it can honestly be merged."""


class Num(str):
    """A number as it was written, so that 1 and 1.0 and 1e0 stay three different things."""


def _object(pairs):
    names = dict(pairs)
    if len(names) != len(pairs):
        raise ValueError("a name is used twice in one object")
    return names


def _no_such(word):
    raise ValueError("%s is not JSON" % word)


def canon(value):
    """One spelling for one value: names sorted, no spaces, numbers as written."""
    if isinstance(value, Num):
        return str(value)
    if isinstance(value, dict):
        return "{%s}" % ",".join("%s:%s" % (json.dumps(name), canon(value[name])) for name in sorted(value))
    if isinstance(value, list):
        return "[%s]" % ",".join(map(canon, value))
    return json.dumps(value)


def read_rows(text, key, label):
    """-> {the key, spelled one way: (the line as it stands, its value spelled one way)}, in file order. Blank lines go."""
    rows = {}
    for number, line in enumerate(text.split("\n"), 1):      # not splitlines: a string may hold U+2028
        if not line.strip(" \t\r"):
            continue
        try:
            value = json.loads(line, object_pairs_hook=_object, parse_int=Num, parse_float=Num, parse_constant=_no_such)
            if not isinstance(value, dict):
                raise ValueError("not a JSON object")
            if key not in value:
                raise ValueError("no %s in this row" % json.dumps(key))
            if not isinstance(value[key], str):
                raise ValueError("%s is not a word or a number" % json.dumps(key))
            name = canon(value[key])
            if name in rows:
                raise ValueError("%s is already the key of an earlier row" % name)
            rows[name] = (line, canon(value))
        except (ValueError, RecursionError) as error:
            why = "nested too deep" if isinstance(error, RecursionError) else str(error)
            raise Unreadable("%s, line %d: %s" % (label, number, why)) from None
    return rows


def merge_rows(base, ours, theirs):
    """Three tables as read_rows gives them. -> (parts, conflicts).

    parts: in order, a line, or for a conflict a tuple (ours, base, theirs) of lines, None where the row isn't there.
    conflicts: [(key, why)], in the same order."""
    same = lambda a, b: (a and a[1]) == (b and b[1])
    settled, why = {}, {}
    for key in {**base, **ours, **theirs}:
        was, mine, yours = base.get(key), ours.get(key), theirs.get(key)
        if same(mine, yours) or same(yours, was):
            settled[key] = mine and mine[0]
        elif same(mine, was):
            settled[key] = yours and yours[0]
        else:
            settled[key] = tuple(row and row[0] for row in (mine, was, yours))
            why[key] = ("added on both sides, and not alike" if was is None else "changed by us and removed by them" if yours is None
                        else "removed by us and changed by them" if mine is None else "changed two ways")
    order, place = list(ours), None                          # ours' order; what only theirs holds goes where it stood there
    after = {}
    for key in theirs:
        if key in ours:
            place = key
        elif settled[key] is not None:
            after.setdefault(place, []).append(key)
    if after:
        order, waiting = [], after.pop(None, [])             # new rows wait behind whatever ours added in the same place
        for key in ours:
            if waiting and key in theirs:
                order += waiting
                waiting = []
            order.append(key)
            waiting += after.get(key, [])
        order += waiting
    order = [key for key in order if settled[key] is not None]
    return [settled[key] for key in order], [(key, why[key]) for key in order if key in why]


def render(parts):
    out = []
    for part in parts:
        if isinstance(part, tuple):
            for mark, line in zip(MARKS, part):
                out += [mark] if line is None else [mark, line]
            out.append(MARKS[3])
        else:
            out.append(part)
    return "".join(line + "\n" for line in out)


def merge(base, ours, theirs, key="id", labels=("base", "ours", "theirs")):
    """Three texts -> (the merged text, conflicts). Raises Unreadable. A side that didn't change the file has no say in it."""
    if ours == theirs or theirs == base:
        return ours, []
    if ours == base:
        return theirs, []
    parts, conflicts = merge_rows(*(read_rows(text, key, label) for text, label in zip((base, ours, theirs), labels)))
    return render(parts), conflicts


def both_whole(ours, theirs):
    """Two files nobody could merge, whole, between conflict marks."""
    ends = lambda text: text if not text or text.endswith(b"\n") else text + b"\n"
    return b"".join((b"<<<<<<< ours\n", ends(ours), b"=======\n", ends(theirs), b">>>>>>> theirs\n"))


def put(path, data):
    """Whole or not at all: a full disk leaves the old file standing."""
    path = os.path.realpath(path)
    handle, beside = tempfile.mkstemp(prefix=".jsonl-merge-", dir=os.path.dirname(path))
    try:
        with os.fdopen(handle, "wb") as fh:
            fh.write(data)
        os.chmod(beside, os.stat(path).st_mode & 0o7777)
        os.replace(beside, path)
    except BaseException:
        os.unlink(beside)
        raise


def say(words):
    print("jsonl-merge: %s" % words, file=sys.stderr)


def main(argv):
    if argv == ["--selftest"]:
        return selftest()
    if not argv or argv[0] in ("--help", "-h"):
        print(__doc__.strip())
        return 0 if argv else 2
    key, write, paths, argv = "id", False, [], list(argv)
    while argv:
        word = argv.pop(0)
        if word == "--write":
            write = True
        elif word == "--key" and argv:
            key = argv.pop(0)
        elif word == "--":
            paths, argv = paths + argv, []
        elif word.startswith("-"):
            say("%s: %s" % (word, "needs a field" if word == "--key" else "no such option"))
            return 2
        else:
            paths.append(word)
    if len(paths) != 3:
        say("needs three files, BASE OURS THEIRS; got %d" % len(paths))
        return 2
    try:
        files = []
        for path in paths:
            with open(path, "rb") as fh:
                files.append(fh.read())
    except OSError as error:
        say("%s: %s" % (error.filename, error.strerror))
        return 2
    code = 0
    try:
        texts = []
        for path, data in zip(paths, files):
            try:
                texts.append(data.decode("utf-8"))
            except UnicodeDecodeError as error:
                raise Unreadable("%s: not UTF-8, from byte %d" % (path, error.start)) from None
        text, conflicts = merge(*texts, key=key, labels=paths)
        data = text.encode("utf-8")
        for name, reason in conflicts:
            say("%s %s: %s" % (key, name, reason))
            code = 1
    except Unreadable as error:
        say(error)
        if not write:
            return 2
        data, code = both_whole(files[1], files[2]), 2
    try:
        if write:
            if data != files[1]:
                put(paths[1], data)
        else:
            sys.stdout.buffer.write(data)
            sys.stdout.buffer.flush()
    except OSError as error:
        say("could not write: %s" % error.strerror)
        return 2
    return code


def selftest():
    row = lambda name, v: '{"id":"%s","v":%s}\n' % (name, v)
    a, b, c, d = row("a", 1), row("b", 1), row("c", 1), row("d", 1)
    checks = {
        "two ends grown at once": merge(a, a + b, a + c) == (a + b + c, []),
        "both changed one row": merge(a + b, row("a", 2) + b, a + row("b", 2)) == (row("a", 2) + row("b", 2), []),
        "removed there, untouched here": merge(a + b, a + b + c, b) == (b + c, []),
        "the same row added twice": merge(a, a + b, a + b + c)[0] == a + b + c,
        "a new row keeps its place": merge(a + b, a + b + d, a + c + b)[0] == a + c + b + d,
        "changed two ways": merge(a, row("a", 2), row("a", 3))[1] == [('"a"', "changed two ways")],
        "spacing is no change": merge(a, '{"v": 1, "id": "a"}\n', a + b)[0] == '{"v": 1, "id": "a"}\n' + b,
        "1 and 1.0 are two values": merge(a, row("a", "1.0"), row("a", 2))[1] != [],
    }
    try:
        merge(a, a + a, b)
        checks["the same key twice"] = False
    except Unreadable:
        checks["the same key twice"] = True
    for name, passed in checks.items():
        if not passed:
            print("RED: %s" % name)
    print("%s: %d of %d checks" % ("GREEN" if all(checks.values()) else "RED", sum(checks.values()), len(checks)))
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
