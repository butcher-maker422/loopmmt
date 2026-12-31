#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""every-way-in: a command tried at each way in, good and bad, and where it let you down.

    python3 every-way-in.py [--good FILE] [--pipe | --words] [--asks "at {}"] [--skip WAY] [--seconds N] [--json] -- COMMAND [ARG ...]

COMMAND  how your program's started, with nothing for it to work on: node shout.js
--good   a file it can work on. Without one, only the ways that need no file are tried.
--pipe   it takes its file on standard input and never by name.        --words   what it takes is words, so a name that isn't a file is fine.
--asks   where the file's name goes, if it isn't simply last.          --skip    leave a way out. Say it once for each.

help       --help says something and ends well                         good       the good file gets an answer
short      -h says the same, or is refused                             again      asked twice, the same answer
stranger   an option it hasn't got is refused                          elsewhere  asked from another folder, the same answer, and nothing left behind
gone       a file that isn't there is refused                          beside     a good file and an option it hasn't got: refused
folder     a folder where a file goes is refused                       second     a good file and one that isn't there: not all's well
alone      with nothing at all, it still ends                          piped      the same file down a pipe: the same answer, or refused
full       the disk's full: it doesn't say all's well                  hung-up    whoever was reading has gone: it ends, and doesn't fall over

Refused is three things: the exit isn't 0, there's a word about it on stderr, and nothing on stdout. No way in may end in a stack trace or run past the clock.
EXIT     0 every way held · 3 some didn't · 2 the command can't be started, or it was asked wrongly

EDGE: every-way-in knows how a command ought to behave at the door; it does NOT know if its answers are right, and it runs your command for real, some fourteen times over.

MIT License. Python 3, standard library only.
"""
import argparse
import json
import os
import re
import shlex
import signal
import subprocess
import sys
import tempfile

STRANGER = "--no-such-option"
# Python, Node, Java and Go, Rust, and a program the computer itself had to stop
FELL = re.compile(rb"Traceback \(most recent call last\)|^\s+at .+[:(].*\d+\)?\s*$|^goroutine \d+ \[|panicked at", re.M)
WAYS = ("help", "short", "stranger", "gone", "folder", "alone", "good", "again", "elsewhere", "beside", "second", "piped", "full", "hung-up")


class Unusable(Exception):
    """it was asked wrongly, or the command won't start"""


def run(words, folder, given, seconds, out=subprocess.PIPE):
    """-> {exit, out, err}. exit is 'late' if the clock ran out. out can be a file to write to, or 'gone' for a reader who's left."""
    ends = None
    if out == "gone":
        ends = os.pipe()
        os.close(ends[0])
        out = ends[1]
    try:
        with open(given or os.devnull, "rb") as held:
            it = subprocess.Popen(words, cwd=folder, stdin=held, stdout=out, stderr=subprocess.PIPE, start_new_session=True)
    except OSError as error:
        raise Unusable("the command won't start: %s" % error)
    finally:
        if ends:
            os.close(ends[1])
    late = False
    try:
        said, wrong = it.communicate(timeout=seconds)
    except subprocess.TimeoutExpired:
        late = True
    finally:
        try:      # and anything it started
            os.killpg(it.pid, signal.SIGKILL)
        except OSError:
            pass
    if late:
        said, wrong = it.communicate()
    return {"exit": "late" if late else it.returncode, "out": said or b"", "err": wrong}


def fell(r):
    """Whatever way it came in, it isn't to do these."""
    if r["exit"] == "late":
        return "never ended"
    if r["exit"] < 0:
        return "was stopped by the computer, signal %d" % -r["exit"]
    return "ended in a stack trace" if FELL.search(r["err"]) else None


def refused(r):
    return (fell(r) or ("said all's well" if r["exit"] == 0 else None) or ("answered as if nothing was wrong" if r["out"].strip() else None)
            or ("refused without a word" if not r["err"].strip() else None))


def every_way_in(command, good=None, pipe=False, words=False, asks="{}", skip=(), seconds=20, folder=".", tell=lambda way: None):
    """-> [{"way", "ran", "exit", "wrong"}], a row for each way tried. wrong is None where it held."""
    if not command:
        raise Unusable("say how your program's started, after --")
    for way in skip:
        if way not in WAYS:
            raise Unusable("%s isn't one of the ways in: %s" % (way, " ".join(WAYS)))
    if "{}" not in asks:
        raise Unusable("--asks has to say where the file goes, with {}")
    if good is not None and not os.path.isfile(good):
        raise Unusable("the good file isn't there: %s" % good)
    folder, good = os.path.abspath(folder), good and os.path.abspath(good)
    whole = lambda w: os.path.join(folder, w) if not os.path.isabs(w) and os.path.isfile(os.path.join(folder, w)) else w
    command, rows, held = [whole(w) for w in command], [], {}
    named = lambda path: [w.replace("{}", path) for w in shlex.split(asks)]
    with tempfile.TemporaryDirectory(prefix="every-way-in-", ignore_cleanup_errors=True) as home:
        gone, there, empty = os.path.join(home, "not-there.txt"), os.path.join(home, "a-folder"), os.path.join(home, "elsewhere")
        os.mkdir(there)
        os.mkdir(empty)
        # What it's given when it's asked properly: the name of a file, or the file itself
        asked, fed = ([], good) if pipe else (named(good) if good else [], None)

        def way(name, judge, more, given=None, where=folder, out=subprocess.PIPE):
            if name in skip:
                return
            r = run(command + more, where, given, seconds, out)
            held[name] = r
            rows.append({"way": name, "ran": more, "exit": r["exit"], "wrong": judge(r)})
            tell(rows[-1])

        def ends_well(r):
            return fell(r) or ("exit %d" % r["exit"] if r["exit"] else None) or (None if r["out"].strip() else "said nothing")

        def same_as(name, or_refused=False):
            def judge(r):
                if fell(r) or (or_refused and not refused(r)):
                    return fell(r)
                was = held.get(name)
                return "exit %d" % r["exit"] if r["exit"] and not (was and was["exit"]) else "gave another answer" if was and r["out"] != was["out"] else None
            return judge
        way("help", ends_well, ["--help"])
        way("short", same_as("help", True), ["-h"])
        way("stranger", refused, [STRANGER])
        if not words:
            way("gone", refused, named(gone), fed)
            way("folder", refused, named(there), fed)
        way("alone", fell, [])
        if not good:
            return rows
        way("good", ends_well, asked, fed)
        way("again", same_as("good"), asked, fed)

        def elsewhere(r):
            left = sorted(os.listdir(empty))
            return same_as("good")(r) or ("left something behind: %s" % " ".join(left) if left else None)
        way("elsewhere", elsewhere, asked, fed, empty)
        way("beside", refused, asked + [STRANGER], fed)
        if not pipe:
            if not words:
                way("second", lambda r: fell(r) or ("said all's well" if r["exit"] == 0 else None if r["err"].strip() else "refused without a word"), asked + [gone])
            way("piped", same_as("good", True), [], good)
        if os.path.exists("/dev/full"):
            with open("/dev/full", "wb") as disk:
                way("full", lambda r: fell(r) or ("said all's well" if r["exit"] == 0 else None), asked, fed, out=disk)
        # A program told by the computer that its reader has left, and stopping there, is how it's meant to go
        way("hung-up", lambda r: None if r["exit"] == -signal.SIGPIPE else fell(r), asked, fed, out="gone")
    return rows


def main(argv):
    command = argv[argv.index("--") + 1:] if "--" in argv else []
    parser = argparse.ArgumentParser(prog="every-way-in.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter, usage=argparse.SUPPRESS)
    parser.add_argument("--good")
    takes = parser.add_mutually_exclusive_group()
    takes.add_argument("--pipe", action="store_true")
    takes.add_argument("--words", action="store_true")
    parser.add_argument("--asks", default="{}")
    parser.add_argument("--skip", action="append", default=[])
    parser.add_argument("--seconds", type=float, default=20)
    parser.add_argument("--json", action="store_true")
    a = parser.parse_args(argv[:argv.index("--")] if "--" in argv else argv)
    tell = (lambda row: None) if a.json else (lambda row: print("  %s %s%s" % ("held  " if not row["wrong"] else "DIDN'T", row["way"], " · " + row["wrong"] if row["wrong"] else ""), flush=True))
    try:
        rows = every_way_in(command, a.good, a.pipe, a.words, a.asks, a.skip, a.seconds, tell=tell)
    except (Unusable, ValueError) as error:
        print("every-way-in: %s" % error, file=sys.stderr)
        return 2
    bad = [row["way"] for row in rows if row["wrong"]]
    if a.json:
        print(json.dumps({"ways": rows, "bad": bad}, ensure_ascii=False))
    else:
        print("%d held, %d didn't" % (len(rows) - len(bad), len(bad)))
    return 3 if bad else 0


if __name__ == "__main__":
    try:
        code = main(sys.argv[1:])
        sys.stdout.flush()
    except BrokenPipeError:      # whoever was reading has gone, and that's their business
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        code = 0
    except OSError as error:
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        sys.stderr.write("every-way-in: couldn't write the answer: %s\n" % error)
        code = 2
    sys.exit(code)
