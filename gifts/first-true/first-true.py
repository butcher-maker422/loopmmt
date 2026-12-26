#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""first-true: find where an ordered list turns from no to yes, in a handful of tries instead of all of them.

    python3 first-true.py [--flip] [--walk] [FILE] -- COMMAND [ARG ...]

Something was fine and now it isn't. Which version, which backup, which day's log? Put the things in order, one to a
line, and give a command that says yes or no about one of them. first-true tries the last and the first, then the
middle, then the middle of the half that's left. A thousand lines take about thirty tries, not a thousand.

    # the first backup that holds the bad row
    ls backups/*.sql | python3 first-true.py -- grep -q 'DROP TABLE' {}

    # the first release whose tests fail  (--flip: yes is exit 1)
    python3 first-true.py --flip releases.txt -- ./run-tests.sh {}

THE COMMAND is run once a try, with every {} in its arguments replaced by the line. No shell is started, so a line is
only ever an argument. It gets an empty stdin and its output is thrown away. Its exit is its answer:
    0 yes        1 no        anything else, or it won't start: it couldn't tell, and the whole run stops
--flip swaps yes and no. A test that couldn't tell is never counted as a no.

THE ANSWER is one line of JSON on stdout:
    {"asked":16,"before":"v1.8.2","broke":null,"first":"v1.9.0","line":41,"lines":97}
    first / line   the first line that said yes, and its number in the file; null when there is none
    before         the last line that said no; null when the very first line said yes
    asked / lines  how many tries it took, out of how many lines (blank lines are passed over)
    broke          null, or [a line that said yes, a later line that said no]

THE RULE IT LEANS ON: once the answer turns to yes, it stays yes. So after it has an answer it tries 2, 4, 8 ... lines
before it, which should all say no, and 1, 3, 7 ... lines after it, which should all say yes. If one doesn't, there is
no answer: it prints the two lines in `broke`. ("Never yes" gets the same look back, from the end.) A list that flips
twice can still fool it: --walk asks every line in order instead, slow and certain.

EXIT  0 found · 1 no line it tried said yes, or no lines · 2 bad usage, an unreadable file, or a test that couldn't tell (nothing on
stdout) · 3 the list breaks the rule

PRINTED EDGE
    first-true trusts that once the test says yes it goes on saying yes: it tells you when one of its looks proves that
    wrong, it cannot see a flip between its looks, and it never says why the answer changed.

It runs the command you give it, as many times as it tries, with your own rights. It writes nothing, opens no
connection of its own and keeps nothing. Only the Python standard library.

    python3 first-true.py --selftest    run the built-in checks and exit
"""
import json
import subprocess
import sys


class CannotTell(Exception):
    """The test gave no answer for a line, so no half can honestly be thrown away."""


def first_true(n, test, walk=False):
    """Where does test(i), for i from 0 to n - 1, first say yes? -> {"first", "broke", "asked"}.

    first: the place, or None when it never does or when the rule broke. broke: None, or [a yes, a later no]. asked:
    the places asked, in order, each at most once. An exception from test passes straight through."""
    asked, known = [], {}

    def ask(i):
        if i not in known:
            known[i] = bool(test(i))
            asked.append(i)
        return known[i]

    def answer(first, broke=None):
        return {"first": first, "broke": broke, "asked": asked}

    if walk:
        for i in range(n):
            ask(i)
        first = next((i for i in range(n) if known[i]), None)
        later_no = next((i for i in range(n) if first is not None and i > first and not known[i]), None)
        return answer(first) if later_no is None else answer(None, [first, later_no])
    if n < 1:
        return answer(None)
    if ask(n - 1):
        low, high = (None, 0) if ask(0) else (0, n - 1)    # low says no, high says yes, and they close in
        while low is not None and high - low > 1:
            middle = (low + high) // 2
            if ask(middle):
                high = middle
            else:
                low = middle
    elif ask(0):
        return answer(None, [0, n - 1])
    else:
        low, high = n - 1, n                               # never, unless a look below finds a yes
    step = 2
    while high - step >= 0:                                # before the answer: every look should say no
        if ask(high - step):
            return answer(None, [high - step, low])
        step *= 2
    step = 1
    while high + step < n:                                 # after it: every look should say yes
        if not ask(high + step):
            return answer(None, [high, high + step])
        step = step * 2 + 1
    return answer(high if high < n else None)


def ask_command(command, flip):
    """-> test(line): run COMMAND with {} replaced by the line, and read its exit as yes or no."""
    def test(line):
        argv = [part.replace("{}", line) for part in command]
        try:
            done = subprocess.run(argv, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        except (OSError, ValueError) as error:
            raise CannotTell("could not start the command for %r: %s" % (line, error))
        if done.returncode not in (0, 1):
            said = done.stderr.decode("utf-8", "replace").strip().splitlines()
            raise CannotTell("the command couldn't tell about %r (exit %d)%s" % (
                line, done.returncode, ": " + said[-1][:200] if said else ""))
        return (done.returncode == 0) != flip
    return test


def read_lines(stream):
    """-> [(line number, line)] for every line that isn't blank."""
    out = []
    for number, line in enumerate(stream.read().split("\n"), 1):
        line = line[:-1] if line.endswith("\r") else line
        if line.strip():
            out.append((number, line))
    return out


def record(rows, found):
    """The answer in the file's own words: a line and its number, never a place in the list."""
    first = found["first"]
    return {"asked": len(found["asked"]), "lines": len(rows),
            "first": None if first is None else rows[first][1], "line": None if first is None else rows[first][0],
            "before": rows[first - 1][1] if first else None,
            "broke": None if found["broke"] is None else [rows[i][0] for i in found["broke"]]}


def refuse(why):
    print("first-true: %s" % why, file=sys.stderr)
    return 2


def main(argv):
    if argv == ["--selftest"]:
        return selftest()
    if not argv or argv[0] in ("--help", "-h"):
        print(__doc__.strip())
        return 0 if argv else 2
    if "--" not in argv:
        return refuse("put -- before the command that says yes or no (see --help)")
    cut = argv.index("--")
    options, command = argv[:cut], argv[cut + 1:]
    flip, walk, files = "--flip" in options, "--walk" in options, []
    for option in options:
        if option in ("--flip", "--walk"):
            continue
        if option.startswith("-") and option != "-":
            return refuse("unknown option %s" % option)
        files.append(option)
    if len(files) > 1:
        return refuse("one FILE at most, not %d" % len(files))
    if not command:
        return refuse("no command after --")
    if not any("{}" in part for part in command[1:]):
        return refuse("no {} in the command's arguments, so every line would get the same answer")
    try:
        if files and files[0] != "-":
            with open(files[0], encoding="utf-8", newline="") as stream:
                rows = read_lines(stream)
        else:
            sys.stdin.reconfigure(encoding="utf-8", newline="")
            rows = read_lines(sys.stdin)
    except (OSError, UnicodeDecodeError) as error:
        return refuse("could not read the list: %s" % error)
    test = ask_command(command, flip)
    try:
        found = first_true(len(rows), lambda i: test(rows[i][1]), walk)
    except CannotTell as error:
        return refuse(str(error))
    print(json.dumps(record(rows, found), sort_keys=True, separators=(",", ":"), ensure_ascii=False))
    return 3 if found["broke"] else 1 if found["first"] is None else 0


def selftest():
    """Every list up to 40 long that keeps the rule, against the plain walk; then lists that break it."""
    faults = 0
    for n in range(41):
        for turn in range(n + 1):            # yes from `turn` on; turn == n is never
            found = first_true(n, lambda i: i >= turn)
            faults += found["first"] != (turn if turn < n else None) or found["broke"] is not None
            faults += len(set(found["asked"])) != len(found["asked"])
    for n in range(1, 11):
        for bits in range(2 ** n):           # every pattern of yes and no there is, ten lines and under
            says = [bool(bits >> i & 1) for i in range(n)]
            found, sure = first_true(n, says.__getitem__), first_true(n, says.__getitem__, walk=True)
            keeps = says == sorted(says)
            faults += keeps and (found["first"], found["broke"]) != (sure["first"], None)
            faults += keeps != (sure["broke"] is None)
            if found["broke"]:
                yes, no = found["broke"]
                faults += keeps or not (yes < no and says[yes] and not says[no])
    print("SELFTEST %s" % ("GREEN" if not faults else "RED: %d fault(s)" % faults))
    return 1 if faults else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
