#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""as-it-was: run any command as if your folder were at an older commit, without touching the one you're in.

    python3 as-it-was.py [--with PATH]... REV -- COMMAND [ARG ...]

Did this test pass last month? How long did the build take at the last release? To find out, you put away what you're doing,
go back, run the thing and come back, and halfway through you remember the file you hadn't saved. This does it in a
throwaway copy. Your folder isn't touched: not a file, not what you've staged, not which branch you're on.

    # did it pass at the last release?
    python3 as-it-was.py v1.8.0 -- ./run-tests.sh

    # go and look around, then type exit
    python3 as-it-was.py HEAD~20 -- bash

    # which commit broke it?  (first-true finds the place, this asks each commit)
    git rev-list --reverse v1.8.0..HEAD | python3 first-true.py --flip -- python3 as-it-was.py {} -- ./run-tests.sh

WHAT THE COMMAND GETS: every file git had at REV and nothing else, in a folder with your folder's name, starting in the same
place in it as you're in now. git works in there, on no branch, starting at REV. AS_IT_WAS holds the commit's full id. Your
stdin, stdout and stderr are the command's own, and so are its arguments: no shell reads them.

    --with PATH    something of yours that git doesn't hold (node_modules, .venv, .env), linked into the same place in the
                   copy. A link, not a copy: what the command writes there, it writes to yours

WHAT COMES BACK: everything the command says, and the command's own exit. When it isn't the command's, a line on stderr says
why: 125 as-it-was couldn't (no such commit, not a repository) · 126 the command can't be run · 127 there's no such command ·
128 and the signal's number if it was stopped by one. (125 is also how git bisect hears "skip this one".)

WHAT IT LEAVES: nothing. The copy is removed however the command ends, Ctrl-C included, and no hook of yours runs when it's
made. Only being killed outright can leave a folder behind, called as-it-was-something, in the temporary folder.

PRINTED EDGE
    as-it-was gives your command an old folder, not an old world: it's today's machine, today's packages and your real
    repository behind it, so a command that commits or pushes does it for real.

It reads git and writes the copy. It opens no connection of its own (git fetches what a partial clone lacks, as it always
does), and it runs your command once. Only the Python standard library, and git.

    python3 as-it-was.py --selftest    run the built-in checks and exit
"""
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time

COULD_NOT, CANNOT_START, NO_SUCH_COMMAND = 125, 126, 127
STOPS = [getattr(signal, name) for name in ("SIGHUP", "SIGINT", "SIGTERM") if hasattr(signal, name)]


class CannotRun(Exception):
    """There is no old folder to run it in, and this says why."""


class Stopped(Exception):
    """Somebody asked as-it-was to stop."""


def git(*words, env=None):
    """One git command's stdout, or a refusal in git's own words."""
    try:
        done = subprocess.run(["git", *words], capture_output=True, text=True, errors="surrogateescape", stdin=subprocess.DEVNULL, env=env)
    except OSError as error:
        raise CannotRun("could not start git: %s" % error) from None
    if done.returncode:
        said = done.stderr.strip().splitlines()
        raise CannotRun(re.sub(r"^(fatal|error): ", "", said[-1])[:300] if said else "git said no")
    return done.stdout


def commit(rev):
    """The full id of the commit REV names, or a refusal that says what to do about it."""
    if not rev or rev.startswith("-"):
        raise CannotRun("%r is no commit" % rev)
    try:
        return git("rev-parse", "--verify", "--quiet", "--end-of-options", rev + "^{commit}").strip()
    except CannotRun:
        if git("rev-parse", "--is-shallow-repository").strip() == "true":
            raise CannotRun("this copy of the repository is shallow and doesn't hold %s. Fetch the history first (git fetch "
                            "--unshallow; on a build server, a checkout depth of 0)" % rev) from None
        raise CannotRun("git knows no commit called %s" % rev) from None


def link(extra, top, copy):
    """Put one thing of yours that git doesn't hold into the same place in the copy, as a link."""
    whole = os.path.join(os.path.realpath(os.path.dirname(os.path.abspath(extra))), os.path.basename(os.path.abspath(extra)))
    top = os.path.realpath(top) if top else None
    if top is None or not whole.startswith(os.path.join(top, "")):
        raise CannotRun("--with %s: it isn't in this repository's folder" % extra)
    if not os.path.lexists(whole):
        raise CannotRun("--with %s: there's no such thing here" % extra)
    there = os.path.join(copy, os.path.relpath(whole, top))
    if os.path.lexists(there):
        raise CannotRun("--with %s: that commit has something there itself" % extra)
    os.makedirs(os.path.dirname(there), exist_ok=True)
    os.symlink(whole, there, target_is_directory=os.path.isdir(whole))


def heard_already(number):
    """Ctrl-C goes to everything in front of the terminal, the command included, so it isn't passed on twice."""
    try:
        with open("/dev/tty", "rb") as terminal:
            return number == signal.SIGINT and os.tcgetpgrp(terminal.fileno()) == os.getpgrp()
    except (OSError, AttributeError):
        return False


def answer(command, folder, env, asked_to_stop):
    """Run the command in FOLDER -> its exit, as a shell would give it. A request to stop is passed on to it, and waited for."""
    try:
        child = subprocess.Popen(command, cwd=folder, env=env)
    except (FileNotFoundError, NotADirectoryError):
        print("as-it-was: there's no command called %s" % command[0], file=sys.stderr)
        return NO_SUCH_COMMAND
    except (OSError, ValueError) as error:
        print("as-it-was: %s can't be run: %s" % (command[0], error), file=sys.stderr)
        return CANNOT_START
    while True:
        try:
            asked_to_stop.running = True
            for number in asked_to_stop.unheard():
                if not heard_already(number):
                    child.send_signal(number)
            code = child.wait()
            asked_to_stop.running = False
            return code if code >= 0 else 128 - code
        except Stopped:
            continue


class AskedToStop:
    """Ctrl-C and its kin, kept until there's somebody to pass them on to. A second one never interrupts the clearing up."""

    def __init__(self):
        self.running, self.numbers, self.passed_on, self.before = False, [], 0, {}

    def __enter__(self):
        if threading.current_thread() is threading.main_thread():
            for number in STOPS:
                if signal.getsignal(number) is not signal.SIG_IGN:   # told to ignore it (nohup): so is the command
                    self.before[number] = signal.signal(number, self.heard)
        return self

    def heard(self, number, _frame):
        self.numbers.append(number)
        if self.running:
            raise Stopped(number)

    def unheard(self):
        new, self.passed_on = self.numbers[self.passed_on:], len(self.numbers)
        return new

    def __exit__(self, *_what):
        for number, was in self.before.items():
            signal.signal(number, was)


def make(copy, old, home, env):
    """Lay the old folder down at COPY -> where git keeps its note of it. When somebody else's copy comes or goes at that very
    moment git trips on it, so that one trouble is waited out."""
    for wait in (0.05, 0.1, 0.2, 0.4, 0.8, None):
        try:
            git("--git-dir=" + home, "-c", "core.hooksPath=" + os.devnull, "-c", "core.sparseCheckout=false", "-c", "checkout.workers=0",
                "worktree", "add", "-q", "--detach", copy, old, env=env)
            break
        except CannotRun as trouble:
            if wait is None or "/worktrees/" not in str(trouble):
                raise
            time.sleep(wait)
    with open(os.path.join(copy, ".git"), encoding="utf-8", errors="surrogateescape") as pointer:
        return os.path.normpath(os.path.join(copy, pointer.read().partition(": ")[2].rstrip("\n")))


def remove(room, note, home):
    """Take the copy away, and git's note of it, whatever the command did to either. The note goes in one move, so nobody
    else's git ever reads half of one. What can't be removed is named."""
    gone = os.path.join(home, os.path.basename(room))
    try:
        if note:
            os.rename(note, gone)
    except OSError:
        pass                                                        # somebody ran `git worktree remove` on it themselves
    for place in (gone, room):
        shutil.rmtree(place, ignore_errors=True)
        if os.path.lexists(place):
            print("as-it-was: couldn't remove all of %s" % place, file=sys.stderr)


def run(rev, command, extras=()):
    """Run COMMAND, a list, in a throwaway copy of this folder as REV had it -> its exit. Raises CannotRun when there's no
    such copy to be had. EXTRAS are paths of yours to link into it."""
    old = commit(rev)
    home = git("rev-parse", "--path-format=absolute", "--git-common-dir")[:-1]
    bare = git("rev-parse", "--is-bare-repository").strip() == "true"
    top, below = (None, "") if bare else (git("rev-parse", "--show-toplevel")[:-1], git("rev-parse", "--show-prefix")[:-1])
    told = git("rev-parse", "--local-env-vars").split()             # what a hook tells its children: which repository, which index
    env = {name: value for name, value in os.environ.items() if name not in told}
    with AskedToStop() as asked_to_stop:
        room, note = tempfile.mkdtemp(prefix="as-it-was-"), None
        copy = os.path.join(os.path.realpath(room), os.path.basename(top or home) or "repository")
        try:
            try:
                note = make(copy, old, home, env)
            except CannotRun:
                if not asked_to_stop.numbers:
                    raise
            if not asked_to_stop.numbers:
                folder = os.path.normpath(os.path.join(copy, below))
                if not os.path.isdir(folder):
                    raise CannotRun("%s wasn't there at %s. Start from the top of the repository" % (below.rstrip("/"), rev))
                for extra in extras:
                    link(extra, top, copy)
                code = answer(command, folder, dict(env, AS_IT_WAS=old, PWD=folder), asked_to_stop)
            return 128 + asked_to_stop.numbers[0] if asked_to_stop.numbers else code
        finally:
            remove(room, note, home)


def main(argv):
    if argv == ["--selftest"]:
        return selftest()
    if not argv or argv[0] in ("--help", "-h"):
        print(__doc__.strip())
        return 0 if argv else COULD_NOT
    extras, rest = [], list(argv)
    while rest and rest[0].startswith("--with"):
        word = rest.pop(0)
        if word == "--with" and rest:
            extras.append(rest.pop(0))
        elif word.startswith("--with=") and len(word) > 7:
            extras.append(word[7:])
        else:
            break
    if len(rest) < 3 or rest[1] != "--" or rest[0].startswith("-"):
        print("as-it-was: it goes like this: as-it-was.py [--with PATH]... REV -- COMMAND [ARG ...]", file=sys.stderr)
        return COULD_NOT
    try:
        return run(rest[0], rest[2:], extras)
    except (CannotRun, OSError) as error:
        print("as-it-was: %s" % error, file=sys.stderr)
        return COULD_NOT


def selftest():
    """A small repository with a mess on top of it: the command sees the old folder, and the mess is still there after."""
    faults = []
    with tempfile.TemporaryDirectory() as room:
        def ask(*words):
            return subprocess.run([sys.executable, os.path.abspath(__file__), *words], cwd=room, capture_output=True, text=True)

        def put(words):
            with open(os.path.join(room, "a"), "w", encoding="utf-8") as fh:
                fh.write(words)
        steps = ["git", "-C", room, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=" + os.devnull]
        subprocess.run([*steps, "init", "-q"], check=True)
        for words in ("old\n", "new\n"):
            put(words)
            subprocess.run([*steps, "add", "a"], check=True)
            subprocess.run([*steps, "commit", "-qm", words.strip()], check=True)
        put("unsaved\n")
        status = [*steps, "status", "--porcelain=v2", "--branch"]
        before = subprocess.run(status, capture_output=True).stdout
        read = "import sys; sys.stdout.write(open('a').read()); sys.exit(7)"
        done = ask("HEAD~1", "--", sys.executable, "-c", read)
        faults += [] if (done.returncode, done.stdout) == (7, "old\n") else ["the command saw %r" % ((done.returncode, done.stdout),)]
        faults += [] if ask("nowhere", "--", "true").returncode == COULD_NOT else ["a commit that isn't there"]
        after = subprocess.run(status, capture_output=True).stdout
        with open(os.path.join(room, "a"), encoding="utf-8") as fh:
            faults += [] if fh.read() == "unsaved\n" and after == before else ["your folder was touched"]
        left = subprocess.run([*steps, "worktree", "list"], capture_output=True, text=True).stdout.splitlines()
        faults += [] if len(left) == 1 else ["a copy was left behind"]
    print("SELFTEST %s" % ("GREEN" if not faults else "RED: " + "; ".join(faults)))
    return 1 if faults else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
