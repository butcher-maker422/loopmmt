#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""who-noticed: a list of ways to break a program, each one tried against your tests, and the ones nobody noticed.

    python3 who-noticed.py BREAKS.json [--in FOLDER] [--seconds N] [--at-once N] [--share NAME] [--json] -- COMMAND [ARG ...]

BREAKS   {"file": "the/program.py", "faults": [{"id": "a", "find": "exact words", "replace": "what goes there", "why": "what that breaks"}, ...]}
         `find` has to be in the file exactly once. "same": true says a break changes nothing, so nobody's expected to notice.
FOLDER   the project the command runs in; this one if you don't say. It's copied and the copy is broken. Yours is never written.
         .git is left behind. A folder named with --share is linked and not copied: node_modules, unless you name others.
EXIT     0 every break was noticed · 3 some got by · 1 the tests don't pass with nothing broken · 2 the list or the command can't be used

EDGE: who-noticed says which breaks your tests saw; it does NOT think the breaks up or say your program's right, and it runs your command, so it can do whatever your command can.

MIT License. Python 3, standard library only.
"""
import argparse
import json
import os
import queue
import shutil
import signal
import subprocess
import sys
import tempfile
import threading


class Unusable(Exception):
    """the list or the command can't be used, and why"""


def put(room, file, text):
    with open(os.path.join(room, file), "w", encoding="utf-8", newline="") as out:
        out.write(text)


def check(breaks, text):
    """Every break has a name of its own and one place to go, or none of them is tried."""
    if not isinstance(breaks, list) or not breaks:
        raise Unusable("there are no breaks in the list")
    seen = set()
    for b in breaks:
        if not isinstance(b, dict) or not all(isinstance(b.get(k), str) for k in ("id", "find", "replace")) or not b["find"]:
            raise Unusable("a break needs an id, a find and a replace")
        if b["id"] in seen:
            raise Unusable("two breaks are called %s" % b["id"])
        seen.add(b["id"])
        first = text.find(b["find"])
        if first < 0 or text.find(b["find"], first + 1) >= 0:
            raise Unusable("%s: what it looks for is in the file %s" % (b["id"], "more than once" if b["find"] in text else "nowhere"))


def ask(command, room, seconds, turn):
    """The tests, once: 'missed' if they passed, 'noticed' if they didn't, 'late' if they never finished."""
    # The same start every time: Python's words shuffled the same way, and none of what it kept from the run before
    env = dict(os.environ, PYTHONHASHSEED="0", **{"PYTHONDONTWRITEBYTECODE": "1", "PYTHONPYCACHEPREFIX": os.path.join(room, ".cache-%d" % turn)})
    try:
        run = subprocess.Popen(command, cwd=room, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    except OSError as error:
        raise Unusable("the command won't start: %s" % error)
    code = "late"
    try:
        code = run.wait(timeout=seconds)
    except subprocess.TimeoutExpired:
        pass
    finally:
        try:      # and whatever the tests started and left behind
            os.killpg(run.pid, signal.SIGKILL)
        except OSError:
            pass
        run.wait()
    if code == "late":
        return code
    return "missed" if code == 0 else "noticed"


def copy_of(folder, home, share):
    room = os.path.join(home, "project")
    shutil.copytree(folder, room, symlinks=True, ignore=shutil.ignore_patterns(".git", *share))
    for name in share:
        if os.path.exists(os.path.join(folder, name)):
            os.symlink(os.path.join(os.path.abspath(folder), name), os.path.join(room, name))
    return room


def who_noticed(breaks, file, command, folder=".", seconds=60, at_once=1, share=("node_modules",), tell=lambda b, how: None):
    """-> {"noticed": [id], "late": [id], "missed": [id], "same": [id], "wrong": [id], "broken": None or a word}

    late: only the clock noticed. same: said to change nothing, and nobody noticed. wrong: said to change nothing, and somebody did."""
    path = os.path.join(folder, file)
    if os.path.isabs(file) or ".." in file.replace("\\", "/").split("/") or not os.path.isfile(path):
        raise Unusable("%s isn't a file in the project" % file)
    try:
        with open(path, encoding="utf-8", newline="") as held:
            text = held.read()
    except UnicodeDecodeError:
        raise Unusable("%s isn't text" % file)
    check(breaks, text)
    if not command:
        raise Unusable("say what runs the tests, after --")
    blank = {"noticed": [], "late": [], "missed": [], "same": [], "wrong": [], "broken": None}
    with tempfile.TemporaryDirectory(prefix="who-noticed-", ignore_cleanup_errors=True) as home:
        first = copy_of(folder, os.path.join(home, "0"), share)
        how = ask(command, first, seconds, 0)
        if how != "missed":
            return dict(blank, broken="late" if how == "late" else "failing")
        waiting, said, fell, lock = queue.Queue(), {}, [], threading.Lock()
        for turn, b in enumerate(breaks, 1):
            waiting.put((turn, b))

        def work(n):
            try:
                room = first if n == 0 else copy_of(folder, os.path.join(home, str(n)), share)
                while not fell:
                    turn, b = waiting.get_nowait()
                    put(room, file, text.replace(b["find"], b["replace"], 1))
                    how = ask(command, room, seconds, turn)
                    with lock:
                        said[b["id"]] = how
                        tell(b, how)
            except queue.Empty:
                pass
            except Exception as error:
                fell.append(error)
        hands = [threading.Thread(target=work, args=(n,)) for n in range(max(1, min(at_once, len(breaks))))]
        for hand in hands:
            hand.start()
        for hand in hands:
            hand.join()
        if fell:
            raise fell[0]
    for b in breaks:
        how = said[b["id"]]
        if b.get("same") is True:
            how = "same" if how == "missed" else "wrong"
        blank[how].append(b["id"])
    return blank


SAYS = {"noticed": "noticed  ", "late": "ran out  ", "missed": "GOT BY   "}


def main(argv):
    command = argv[argv.index("--") + 1:] if "--" in argv else []
    parser = argparse.ArgumentParser(prog="who-noticed.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter, usage=argparse.SUPPRESS)
    parser.add_argument("breaks")
    parser.add_argument("--in", dest="folder", default=".")
    parser.add_argument("--seconds", type=float, default=60)
    parser.add_argument("--at-once", type=int, default=1)
    parser.add_argument("--share", action="append")
    parser.add_argument("--json", action="store_true")
    a = parser.parse_args(argv[:argv.index("--")] if "--" in argv else argv)
    tell = (lambda b, how: None) if a.json else (lambda b, how: print("  %s %s · %s" % (SAYS[how], b["id"], b.get("why", "")), flush=True))
    try:
        with open(a.breaks, encoding="utf-8") as held:
            sheet = json.load(held)
        if not isinstance(sheet, dict) or not isinstance(sheet.get("file"), str):
            raise Unusable("the list doesn't say which file")
        got = who_noticed(sheet.get("faults"), sheet["file"], command, a.folder, a.seconds, a.at_once, a.share or ("node_modules",), tell)
    except (OSError, ValueError, Unusable) as error:
        print("who-noticed: %s" % error, file=sys.stderr)
        return 2
    if a.json:
        print(json.dumps(got, ensure_ascii=False))
    elif got["broken"]:
        print("The tests %s with nothing broken, so there's nothing to learn yet." % ("never finish" if got["broken"] == "late" else "don't pass"))
    else:
        seen = len(got["noticed"]) + len(got["late"])
        print("%d noticed, %d got by%s" % (seen, len(got["missed"]), "".join(" · " + w for w in (
            "%d only because time ran out" % len(got["late"]) if got["late"] else "", "%d said to change nothing, and did: %s" % (len(got["wrong"]), " ".join(got["wrong"])) if got["wrong"] else "") if w)))
    return 1 if got["broken"] else 3 if got["missed"] or got["wrong"] else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
