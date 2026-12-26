#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""stood-before: turn on a strict check today, and only answer for what's new or touched since.

    CHECK | python3 stood-before.py --since REV [--at REV] [--key NAME] [--standing | --json] [FILE]
    python3 stood-before.py --since REV [options] [--ok 0,1] -- CHECK [ARG ...]

You want to turn on a strict check. It finds fourteen hundred things wrong, all of them old, so nobody turns it on. A
town has the same trouble when it passes a building code, and nobody tears down the old houses: what stood before the
code may go on standing, and when you build or rebuild, you meet it. This does that for any check.

    # the rule began at v1.0
    flake8 | python3 stood-before.py --since v1.0

    # or let it run the check, so a check that crashes can't look like a clean day
    python3 stood-before.py --since v1.0 -- flake8 src

There is no list of old problems to keep. The day the rule began is a commit, and git knows what every file was.

WHAT MAY STAND: a finding in a file whose bytes are what they were on the day, at the same path or moved whole to another.
WHAT'S YOURS TO FIX, and why:
    new        the file wasn't there on the day          changed    it was, with other bytes
    copied     the path is new and its bytes aren't, and there are more of them now than there were
An edit that was taken back is no edit. A copy of an old file is a new file.

WHICH LINES ARE FINDINGS: a line that begins with a file's name and then : or ( or nothing more (src/a.py:12:3: E501, or
src/a.ts(12,3): error, or a bare src/a.py), or a line of JSON whose "path" is the file (--key NAME if it's called something
else). An indented line goes with the finding above it. A line like gone.py:12 about a file that isn't there is one it
can't tell about, and so is a line that names a file further in (ruff's long form does: ask it for --output-format concise).
Any other line, a banner or a total, is passed over and counted.

WHAT IT READS: --since REV is the day. --at REV is now; left out, now is the files on your disk, changes you haven't
committed and all.

WHAT COMES OUT: the findings to fix, exactly as your check wrote them. --standing prints the ones that may stand instead.
--json prints one record. The last line on stderr is the count:
    stood-before: 3 to fix (2 changed, 1 new); 1397 stood before v1.0; 0 can't tell; 1 line passed over

A check that writes its findings to stderr (most compilers) needs them sent to stdout first: 2>&1 before the pipe.

EXIT  0 nothing to fix · 1 something to fix · 2 bad usage, a day git doesn't have, a line it couldn't tell about, or a check
that broke. With --, your check's exits 0 and 1 mean it ran; --ok says which others do.

PRINTED EDGE
    stood-before judges files, not lines: change one letter of a file and everything your check says about it is yours to
    fix, and it takes your check's word for what is wrong.

It reads git and the findings. It writes nothing, opens no connection and keeps nothing, and it runs a check only when you
put one after --, once, through no shell. Only the Python standard library, and git.

    python3 stood-before.py --selftest    run the built-in checks and exit
"""
import argparse
import collections
import itertools
import json
import os
import re
import subprocess
import sys

WHYS = ("changed", "copied", "new")
LOOKS_LIKE_ONE = re.compile(rb"(?!\d+:)(?:[^\s:(]+|[^:(]*\.\w+)(?::\d|\(\d+(?:,\d+)*\):)")     # gone.py:12 or gone.ts(12,3):
NAMED_INSIDE = re.compile(rb"([^\s:(\"'<>]+)[:(]\d")                                               # --> src/a.py:12
GONE, INSIDE = "it names no file that is here now", "it names a file, but not at its start: ask your check for one finding to a line"


class CannotRun(Exception):
    """There is no honest answer to give, and this says why."""


def stood_before(before, now):
    """-> why(path): None when the file stood before and may stand; else "changed", "copied", "new" or "missing".

    BEFORE and NOW are {path: bytes' id}, the day the rule began and today. A move is not a change and a copy is new: a new
    path whose bytes stand in no more places now than they did on the day got them by a move."""
    then, today = collections.Counter(before.values()), collections.Counter(now.values())

    def why(path):
        blob = now.get(path)
        if blob is None:
            return "missing"
        if before.get(path) == blob:
            return None
        if path in before:
            return "changed"
        if blob not in then:
            return "new"
        return None if today[blob] <= then[blob] else "copied"
    return why


# ---- what git says ---------------------------------------------------------------------------------------------------
def git(*words, given=None):
    """One git command's bytes. It never writes, asks, or fetches."""
    env = dict(os.environ, GIT_OPTIONAL_LOCKS="0", GIT_TERMINAL_PROMPT="0", GIT_NO_LAZY_FETCH="1", LC_ALL="C")
    try:
        done = subprocess.run(["git", *words], input=given, capture_output=True, env=env)
    except OSError as error:
        raise CannotRun("could not start git: %s" % error)
    if done.returncode:
        raise CannotRun(done.stderr.decode("utf-8", "replace").strip().splitlines()[0][:200] if done.stderr.strip() else "git said no")
    return done.stdout


def commit(name):
    """The commit NAME stands for, or a refusal that says what to do about it."""
    if name.startswith("-"):
        raise CannotRun("%s is an option, not a commit" % name)
    try:
        return git("rev-parse", "--verify", "--quiet", name + "^{commit}").decode().strip()
    except CannotRun:
        if git("rev-parse", "--is-shallow-repository").strip() == b"true":
            raise CannotRun("this copy of the repository is shallow and doesn't hold %s. Fetch the history first "
                            "(git fetch --unshallow; on a build server, a checkout depth of 0)" % name) from None
        raise CannotRun("git knows no commit called %s" % name) from None


def files_at(name):
    """{path: blob id} for every file of a commit."""
    out = {}
    for entry in git("ls-tree", "-r", "-z", "--full-tree", commit(name)).split(b"\0"):
        if entry:
            facts, path = entry.split(b"\t", 1)
            _mode, kind, blob = facts.split()
            if kind == b"blob":
                out[path] = blob
    return out


class Disk:
    """The files as they are on the disk: the last commit's, and whatever has been changed, added or removed since."""

    def __init__(self, top):
        self.top, self.files = top, files_at("HEAD")
        said = git("-C", top, "status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames")
        for entry in said.split(b"\0"):
            self.files.pop(entry[3:], None)
        self.look([entry[3:] for entry in said.split(b"\0") if entry])

    def look(self, paths):
        """Read these paths from the disk into the map, where a file is there."""
        plain = []
        for path in paths:
            whole = os.path.join(os.fsencode(self.top), path)
            if os.path.islink(whole):
                self.files[path] = git("hash-object", "--stdin", given=os.readlink(whole)).strip()
            elif os.path.isfile(whole):
                plain.append(path)
        for some in ([p for p in plain if b"\n" not in p], *([p] for p in plain if b"\n" in p)):
            if some:                                      # by their paths, so git's own line-ending rules apply
                ids = (git("-C", self.top, "hash-object", "--stdin-paths", given=b"\n".join(some) + b"\n") if b"\n" not in some[0]
                       else git("-C", self.top, "hash-object", "--", some[0]))
                self.files.update(zip(some, ids.split()))

    def __contains__(self, path):
        if path not in self.files:
            self.look([path])                             # a file git was told to ignore is still a file
        return path in self.files


# ---- what the check says ---------------------------------------------------------------------------------------------
def from_the_top(path, top, prefix):
    """A path as a check writes it -> as git writes it, or None when it's outside the repository."""
    if os.sep != "/":
        path = path.replace(os.fsencode(os.sep), b"/")
    if os.path.isabs(path):
        for base in (os.fsencode(top), os.path.realpath(os.fsencode(top))):
            if path.startswith(base.rstrip(b"/") + b"/"):
                path = path[len(base.rstrip(b"/")) + 1:]
                break
        else:
            return None
    else:
        path = prefix + path
    path = os.path.normpath(path).replace(os.fsencode(os.sep), b"/")
    return None if path in (b".", b"..") or path.startswith(b"../") else path


def beginnings(line):
    """Every beginning of a line that could be a file's name, shortest first."""
    for i, byte in enumerate(line):
        if byte in b":(" and i:
            yield line[:i]
    yield line


def read_finding(line, there, key):
    """-> ("finding", path) · ("cannot tell", why) · ("under", why it matters if nothing is above it) · ("passed over", None)."""
    text = line.strip()
    if text and (key is not None or text.startswith(b"{")):
        try:
            path = json.loads(text)[key or "path"]
            path = there(os.fsencode(path))
        except (ValueError, KeyError, TypeError):
            return "cannot tell", "no file's name could be read from it"
        return ("finding", path) if path else ("cannot tell", GONE)
    for part in beginnings(text) if text else ():
        path = there(part)
        if path:
            return "finding", path
    inside = any(there(m.group(1)) for m in NAMED_INSIDE.finditer(text))
    if text and line[:1] in b" \t":
        return "under", INSIDE if inside else None
    if inside or LOOKS_LIKE_ONE.match(text):
        return "cannot tell", INSIDE if inside else GONE
    return "passed over", None


def sort_findings(lines, there, why, key=None):
    """-> {"fix": [(line number, path, why)], "stand": n, "cannot_tell": [(line number, why)], "passed_over": n,
    "out": {"fix": [lines], "stand": [lines]}}, the lines kept as they came."""
    said = {"fix": [], "stand": 0, "cannot_tell": [], "passed_over": 0, "out": {"fix": [], "stand": []}}
    goes = None                                           # where the finding above went, for what's indented under it
    for number, line in enumerate(lines, 1):
        kind, found = read_finding(line, there, key)
        if kind == "under" and goes is not None:
            goes.append(line)
            continue
        if kind == "under":
            kind = "cannot tell" if found else "passed over"
        goes = None
        if kind == "passed over":
            said["passed_over"] += 1
        elif kind == "cannot tell":
            said["cannot_tell"].append((number, found))
            goes = []
        else:
            reason = why(found)
            goes = said["out"]["fix" if reason else "stand"]
            goes.append(line)
            if reason:
                said["fix"].append((number, found, reason))
            else:
                said["stand"] += 1
    return said


def run_check(command, fine):
    """Run the check, once -> (its lines, its exit). A check that broke has nothing to say."""
    try:
        done = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE)
    except (OSError, ValueError) as error:
        raise CannotRun("could not start the check: %s" % error)
    if done.returncode not in fine:
        raise CannotRun("the check broke (exit %d), so what it didn't say means nothing. If that exit is fine, name it: "
                        "--ok %s" % (done.returncode, ",".join(str(n) for n in sorted(fine | {done.returncode}))))
    return done.stdout.splitlines(keepends=True), done.returncode


def count(n, word):
    return "%d %s%s" % (n, word, "" if n == 1 else "s")


def summary(said, since):
    whys = collections.Counter(reason for _n, _path, reason in said["fix"])
    parts = ", ".join("%d %s" % (whys[w], w) for w in WHYS if whys[w])
    return "stood-before: %d to fix%s; %d stood before %s; %d can't tell; %s passed over" % (
        len(said["fix"]), " (%s)" % parts if parts else "", said["stand"], since, len(said["cannot_tell"]), count(said["passed_over"], "line"))


def options(argv):
    ap = argparse.ArgumentParser(prog="stood-before", add_help=False, allow_abbrev=False)
    ap.add_argument("--since", required=True); ap.add_argument("--at"); ap.add_argument("--key")
    ap.add_argument("--ok", default="0,1"); ap.add_argument("file", nargs="?", default="-")
    how = ap.add_mutually_exclusive_group()
    how.add_argument("--standing", action="store_true"); how.add_argument("--json", action="store_true")
    return ap.parse_args(argv)


def main(argv):
    if argv == ["--selftest"]:
        return selftest()
    if not argv or argv[0] in ("--help", "-h"):
        print(__doc__.strip())
        return 0 if argv else 2
    cut = argv.index("--") if "--" in argv else len(argv)
    command = argv[cut + 1:]
    asked = options(argv[:cut])
    try:
        if cut < len(argv) and not command:
            raise CannotRun("no check after --")
        if command and asked.file != "-":
            raise CannotRun("findings from %s or from a check after --, not both" % asked.file)
        if not re.fullmatch(r"\d+(,\d+)*", asked.ok):
            raise CannotRun("--ok wants exits, like 0,1,2")
        top = os.fsdecode(git("rev-parse", "--show-toplevel")[:-1])
        prefix = git("rev-parse", "--show-prefix")[:-1]
        before = files_at(asked.since)
        if command:
            lines, code = run_check(command, {int(n) for n in asked.ok.split(",")})
        elif asked.file == "-":
            lines, code = sys.stdin.buffer.read().splitlines(keepends=True), 0
        else:
            with open(asked.file, "rb") as stream:
                lines, code = stream.read().splitlines(keepends=True), 0
        now = files_at(asked.at) if asked.at else Disk(top)

        def there(path):
            path = from_the_top(path, top, prefix)
            return path if path and path in now else None
        found = {path for kind, path in (read_finding(line, there, asked.key) for line in lines) if kind == "finding"}
        said = sort_findings(lines, there, stood_before(before, now if asked.at else now.files), asked.key)
        if code and not found and not said["cannot_tell"]:
            raise CannotRun("the check exited %d and no line it printed begins with a file's name. (If that's how it says all "
                            "clear, as grep does, pipe it in instead.)" % code)
    except (CannotRun, OSError) as error:
        print("stood-before: %s" % error, file=sys.stderr)
        return 2
    if asked.json:
        print(json.dumps({"at": asked.at, "since": asked.since, "stand": said["stand"], "passed_over": said["passed_over"],
                          "findings": len(said["fix"]) + said["stand"] + len(said["cannot_tell"]),
                          "cannot_tell": [n for n, _why in said["cannot_tell"]],
                          "fix": [{"line": n, "path": path.decode("utf-8", "replace"), "why": reason} for n, path, reason in said["fix"]]},
                         sort_keys=True, separators=(",", ":"), ensure_ascii=False))
    else:
        for line in said["out"]["stand" if asked.standing else "fix"]:
            sys.stdout.buffer.write(line if line.endswith(b"\n") else line + b"\n")
        sys.stdout.buffer.flush()
    for number, reason in said["cannot_tell"][:5]:
        print("stood-before: can't tell about line %d: %s" % (number, reason), file=sys.stderr)
    print(summary(said, asked.since), file=sys.stderr)
    return 2 if said["cannot_tell"] else 1 if said["fix"] else 0


def selftest():
    """Every pair of small folders there is, against the rule said another way: how many gave the bytes up, how many took them on."""
    faults, paths = 0, ("a", "b", "c")
    folders = [dict((p, x) for p, x in zip(paths, bytes_) if x) for bytes_ in itertools.product((None, "1", "2"), repeat=3)]
    for before in folders:
        for now in folders:
            why = stood_before(before, now)
            for blob in "12":
                old, new = {p for p in before if before[p] == blob}, {p for p in now if now[p] == blob}
                for path in new:
                    if path in old:
                        want = None
                    elif path in before:
                        want = "changed"
                    elif not old:
                        want = "new"
                    else:                                 # they all moved when no more took these bytes on than gave them up
                        want = None if len(new - old) <= len(old - new) else "copied"
                    faults += why(path) != want
            faults += any(why(p) != "missing" for p in paths if p not in now)
    print("SELFTEST %s" % ("GREEN" if not faults else "RED: %d fault(s)" % faults))
    return 1 if faults else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
