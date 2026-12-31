#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""if-just-one-fails: run a script once for every command it calls, with just that one call failing, and see if it says so.

    python3 if-just-one-fails.py TOOL [--leave N] [--trouble N]... [--wait SECONDS] [--json] -- COMMAND [ARG ...]

TOOL       the program whose calls are to fail, by name: git, curl, psql
COMMAND    your script, and what it's given. It runs twice as it is, and then once for each call it makes to TOOL
--leave    what the failed call leaves with. 2 if you don't say
--trouble  what your script leaves with to say it couldn't do it. Say it once for each. Left out, anything but 0 and what it
           leaves with on a good day
--wait     how many seconds a run gets before it's given up on. 60 if you don't say
EXIT       0 it never gave a wrong answer · 3 it did, or it hung · 4 it can't tell, and says why · 2 it was asked wrongly

A run with a failed call is fine if your script says exactly what it says on a good day, because it tried again or didn't need
it; or if it leaves with trouble. Anything else is a wrong answer given with a straight face.

EDGE: if-just-one-fails catches calls to a program found by name on the PATH; it does NOT see one started by its full path, a call that comes back wrong without failing, or two calls made at the same moment.

MIT License. Python 3 on Linux or a Mac, standard library only.
"""
import argparse
import json
import os
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile

STAND_IN = """#!/bin/sh
{ for word in "$@"; do printf '%%s\\037' "$word"; done; printf '\\036'; } >> %s
if [ "$(%s -cd '\\036' < %s | %s -c)" -eq %d ]; then echo '%s: made to fail, by if-just-one-fails' >&2; exit %d; fi
exec %s "$@"
"""


class Unusable(Exception):
    """it was asked wrongly"""


def judged(quiet, code, said, trouble):
    """How a run with one call failed came out, next to a good day: same, owned up, lied or hung."""
    if code is None:
        return "hung"
    if (code, said) == (quiet[0], quiet[1]):
        return "same"
    if trouble:
        return "owned up" if code in trouble else "lied"
    return "owned up" if code not in (0, quiet[0]) else "lied"


def if_just_one_fails(run, trouble=()):
    """run(nth) does the work with its nth call failing (0: none of them), and gives back (what it left with, what it said, [its calls]).
    -> {"left": on a good day, "calls": [{"call", "words", "left", "as"}], "cant_tell": None or why}"""
    quiet, again = run(0), run(0)
    out = {"left": quiet[0], "calls": [], "cant_tell": None}
    if quiet[0] is None:
        return dict(out, cant_tell="it doesn't finish even when nothing fails")
    if not quiet[2]:
        return dict(out, cant_tell="it never makes the call, so nothing was failed")
    if quiet != again:
        return dict(out, cant_tell="two runs with nothing failing don't agree")
    for nth in range(1, len(quiet[2]) + 1):
        code, said, made = run(nth)
        if made[:nth] != quiet[2][:nth]:
            return dict(out, calls=[], cant_tell="run %d asked for something else before anything had failed, so the runs before it left something behind" % nth)
        out["calls"].append({"call": nth, "words": made[nth - 1], "left": code, "as": judged(quiet, code, said, trouble)})
    return out


class Script:
    """run() for a command: TOOL is stood in for by a few lines of shell that count, and fail when it's time."""

    def __init__(self, tool, command, room, leave=2, wait=60):
        self.tool, self.command, self.room, self.leave, self.wait, self.count = tool, command, room, leave, wait, 0
        self.real, self.tr, self.wc = (shutil.which(name) for name in (tool, "tr", "wc"))
        if not self.real or os.path.basename(tool) != tool:
            raise Unusable("there's no %s on the PATH. It wants a name, and not where it is" % tool)

    def calls(self, log):
        with open(log, encoding="utf-8", errors="replace", newline="") as held:
            return [one.split("\x1f")[:-1] for one in held.read().split("\x1e")[:-1]]

    @staticmethod
    def stop(ran):
        os.killpg(ran.pid, signal.SIGKILL)      # and whatever it had started
        ran.wait()

    def __call__(self, nth):
        self.count += 1
        place = os.path.join(self.room, str(self.count))
        os.mkdir(place)
        log, said = os.path.join(place, "log"), os.path.join(place, "said")
        os.mkdir(os.path.join(place, "bin"))
        stand_in = os.path.join(place, "bin", self.tool)
        with open(stand_in, "w", encoding="utf-8") as out:
            q = shlex.quote
            out.write(STAND_IN % (q(log), q(self.tr), q(log), q(self.wc), nth or -1, self.tool.replace("'", ""), self.leave, q(os.path.abspath(self.real))))
        os.chmod(stand_in, 0o755)
        open(log, "w").close()
        env = dict(os.environ, PATH=os.path.join(place, "bin") + os.pathsep + os.environ.get("PATH", ""))
        with open(said, "wb") as out:
            try:
                ran = subprocess.Popen(self.command, stdout=out, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL, env=env, start_new_session=True)
            except OSError as error:
                raise Unusable("your command wouldn't start: %s" % error)
            try:
                code = ran.wait(self.wait)
            except subprocess.TimeoutExpired:
                self.stop(ran)
                return None, b"", self.calls(log)
            except BaseException:      # somebody's stopped us, so nothing of ours stays running
                self.stop(ran)
                raise
        with open(said, "rb") as held:
            return code, held.read(), self.calls(log)


WORDS = {"same": "the same answer as ever", "owned up": "owned up, and left with %s", "lied": "LIED. It left with %s and said something else", "hung": "HUNG. It never came back"}


def in_words(tool, got):
    if got["cant_tell"]:
        yield "can't tell: " + got["cant_tell"]
        return
    for r in got["calls"]:
        said = WORDS[r["as"]]
        yield "  call %d · %s · %s" % (r["call"], " ".join([tool] + r["words"])[:90], said % r["left"] if "%s" in said else said)


def left_with(got):
    if got["cant_tell"]:
        return 4
    return 3 if any(r["as"] in ("lied", "hung") for r in got["calls"]) else 0


def main(argv):
    parser = argparse.ArgumentParser(prog="if-just-one-fails.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter, usage=argparse.SUPPRESS)
    parser.add_argument("tool")
    parser.add_argument("--leave", type=int, default=2)
    parser.add_argument("--trouble", type=int, action="append", default=[])
    parser.add_argument("--wait", type=float, default=60)
    parser.add_argument("--json", action="store_true")
    cut = argv.index("--") if "--" in argv else len(argv)
    a, command = parser.parse_args(argv[:cut]), argv[cut + 1:]
    try:
        if not command:
            raise Unusable("your command goes after --")
        if not 1 <= a.leave <= 255 or a.wait <= 0:
            raise Unusable("a failed call leaves with 1 to 255, and a run gets more than no time")
        with tempfile.TemporaryDirectory() as room:
            got = if_just_one_fails(Script(a.tool, command, room, a.leave, a.wait), a.trouble)
    except (OSError, Unusable) as error:
        print("if-just-one-fails: %s" % error, file=sys.stderr)
        return 2
    print(json.dumps(got, ensure_ascii=False) if a.json else "\n".join(in_words(a.tool, got)))
    return left_with(got)


def told_to_stop(number, _):
    sys.exit(128 + number)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, told_to_stop)
    signal.signal(signal.SIGINT, told_to_stop)
    try:
        code = main(sys.argv[1:])
        sys.stdout.flush()
    except BrokenPipeError:      # whoever was reading has gone, and that's their business
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        code = 0
    except OSError as error:
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        sys.stderr.write("if-just-one-fails: couldn't write the answer: %s\n" % error)
        code = 2
    sys.exit(code)
