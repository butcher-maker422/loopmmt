#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""python3 test_every-way-in.py: exit 0 all hold, 1 one doesn't"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "every-way-in.py")
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("every_way_in", TOOL)
E = importlib.util.module_from_spec(spec)
spec.loader.exec_module(E)

# A small command that adds up a file of numbers and behaves itself, but for the slips it's asked to make
TOY = '''import json, os, sys
SLIPS = set(%r)
def stop(word, code=2):
    if "wordless" not in SLIPS:
        sys.stderr.write("toy: " + word + "\\n")
    sys.exit(code)
def say(text):
    if "falls-over" in SLIPS:
        sys.stdout.write(text); sys.stdout.flush(); sys.exit(0)
    try:
        sys.stdout.write(text); sys.stdout.flush()
    except OSError as error:
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        if isinstance(error, BrokenPipeError) or "never-mind" in SLIPS:
            sys.exit(0)
        stop("couldn't write", 1)
    sys.exit(0)
a = sys.argv[1:]
if a in (["--help"], ["-h"]) and not (a == ["-h"] and "no-short" in SLIPS):
    if "help-ends-badly" in SLIPS and a == ["--help"]:
        print("toy: adds up"); sys.exit(2)
    say("toy: adds up\\n" + ("in short\\n" if a == ["-h"] and "short-differs" in SLIPS else ""))
strange = [w for w in a if w.startswith("--")]
if strange and "deaf" not in SLIPS:
    if "on-the-wrong-side" in SLIPS:
        print("no such option"); sys.exit(2)
    stop("no such option " + strange[0])
files = [w for w in a if not w.startswith("--")]
if len(files) > 1 and "one-will-do" not in SLIPS:
    stop("one file at a time")
if "waits" in SLIPS and not files and not strange:
    import time; time.sleep(60)
if "pipe-only" in SLIPS and files:
    stop("no names, it comes down a pipe")
if "trips" in SLIPS and files:
    text = open(files[0]).read()
elif files:
    try:
        text = open(files[0]).read()
    except OSError as error:
        if "makes-do" in SLIPS:
            text = ""
        else:
            stop("can't read " + files[0])
else:
    text = sys.stdin.read() + ("9" if "hears-wrong" in SLIPS else "")
if "litters" in SLIPS:
    open("toy.log", "w").close()
say(str(sum(int(w) for w in text.split()) + (os.getpid() if "changes-its-mind" in SLIPS else 0)) + "\\n")
'''


class Ways(unittest.TestCase):
    def setUp(self):
        self.home = tempfile.TemporaryDirectory()
        self.addCleanup(self.home.cleanup)
        self.good = self.put("good.txt", "1 2 3\n")

    def put(self, name, text):
        path = os.path.join(self.home.name, name)
        with open(path, "w", encoding="utf-8") as out:
            out.write(text)
        return path

    def go(self, *slips, **more):
        toy = self.put("toy.py", TOY % (sorted(slips),))
        rows = E.every_way_in([sys.executable, toy], **dict({"good": self.good, "seconds": 5, "folder": self.home.name}, **more))
        self.rows = {r["way"]: r for r in rows}
        return {r["way"]: r["wrong"] for r in rows if r["wrong"]}

    def test_a_command_that_behaves_holds_at_every_way_in(self):
        self.assertEqual(self.go(), {})
        self.assertEqual(tuple(self.rows), E.WAYS)

    def test_each_slip_is_caught_at_its_own_door_and_no_other(self):
        for slip, ways in (("deaf", {"stranger", "beside"}), ("wordless", {"stranger", "gone", "folder", "beside", "second"}), ("on-the-wrong-side", {"stranger", "beside"}), ("help-ends-badly", {"help"}), ("short-differs", {"short"}), ("no-short", set()),
                           ("makes-do", {"gone", "folder"}), ("trips", {"gone", "folder"}), ("one-will-do", {"second"}), ("hears-wrong", {"piped"}), ("changes-its-mind", {"again", "elsewhere", "piped"}), ("litters", {"elsewhere"}), ("never-mind", {"full"}), ("falls-over", {"full", "hung-up"})):
            with self.subTest(slip):
                self.assertEqual(set(self.go(slip)), ways)

    def test_it_says_what_went_wrong(self):
        self.assertEqual(self.go("deaf")["stranger"], "said all's well")
        self.assertEqual(self.go("trips")["gone"], "ended in a stack trace")
        self.assertEqual(self.go("on-the-wrong-side")["stranger"], "answered as if nothing was wrong")
        self.assertEqual(self.go("wordless")["gone"], "refused without a word")
        self.assertEqual(self.go("litters")["elsewhere"], "left something behind: toy.log")
        self.assertEqual(self.go("help-ends-badly")["help"], "exit 2")

    def test_a_command_that_waits_for_ever_is_stopped_and_so_is_what_it_started(self):
        self.assertEqual(self.go("waits", seconds=1)["alone"], "never ended")
        mark = os.path.join(self.home.name, "alive")
        child = self.put("child.py", "import subprocess, sys, time\nsubprocess.Popen([sys.executable, '-c', \"import time; time.sleep(2); open(%r, 'w')\"])\ntime.sleep(30)\n" % mark)
        rows = E.every_way_in([sys.executable, child], seconds=0.7, skip=("help", "short", "stranger", "gone", "folder"))
        self.assertEqual([r["wrong"] for r in rows], ["never ended"])
        import time
        time.sleep(2)
        self.assertFalse(os.path.exists(mark))

    def test_with_no_good_file_only_the_ways_that_need_none_are_tried(self):
        self.go(good=None)
        self.assertEqual(tuple(self.rows), E.WAYS[:6])

    def test_a_command_fed_down_a_pipe_is_caught_passing_over_a_name(self):
        toy = self.put("pipe.py", "import sys\nif '--help' in sys.argv: print('adds'); sys.exit()\nprint(sum(map(int, sys.stdin.read().split())))\n")
        rows = E.every_way_in([sys.executable, toy], self.good, pipe=True, skip=("full", "hung-up"))
        self.assertEqual([r["way"] for r in rows if r["wrong"]], ["short", "stranger", "gone", "folder", "beside"])
        self.assertEqual({r["way"] for r in rows} & {"second", "piped"}, set())
        self.assertEqual(self.go("pipe-only", pipe=True), {})

    def test_a_command_that_takes_words_is_not_asked_about_files(self):
        echo = self.put("echo.py", "import sys\na = sys.argv[1:]\nif a in (['--help'], ['-h']): print('says it'); sys.exit()\nif any(w[:2] == '--' for w in a): sys.exit('no')\nprint(*a)\n")
        rows = E.every_way_in([sys.executable, echo], self.good, words=True, skip=("full", "hung-up", "piped"))
        self.assertEqual([r["way"] for r in rows if r["wrong"]], [])
        self.assertEqual({r["way"] for r in rows} & {"gone", "folder", "second"}, set())

    def test_the_file_goes_where_you_say(self):
        toy = self.put("at.py", "import sys\nif len(sys.argv) == 3 and sys.argv[1] == 'at': print(open(sys.argv[2]).read())\nelse: sys.exit('at FILE')\n")
        rows = E.every_way_in([sys.executable, toy], self.good, asks="at {}", skip=("help", "gone", "folder", "full", "hung-up"))
        self.assertEqual([r["wrong"] for r in rows], [None] * len(rows))
        self.assertEqual([r["ran"] for r in rows if r["way"] == "good"], [["at", self.good]])

    def test_a_program_named_from_where_you_stand_is_found_from_elsewhere_too(self):
        self.go()
        rows = E.every_way_in([sys.executable, "toy.py"], "good.txt" if os.getcwd() == self.home.name else self.good, folder=self.home.name)
        self.assertEqual([r["way"] for r in rows if r["wrong"]], [])

    def test_a_program_that_ends_when_its_reader_leaves_has_done_nothing_wrong(self):
        cut = self.put("cut.py", "import os, signal\nsignal.signal(signal.SIGPIPE, signal.SIG_DFL)\nos.write(1, b'x' * 9)\n")
        rows = E.every_way_in([sys.executable, cut], self.good, skip=E.WAYS[:-1])
        self.assertEqual((rows[0]["exit"], rows[0]["wrong"]), (-13, None))
        died = self.put("died.py", "import os, signal\nos.kill(os.getpid(), signal.SIGSEGV)\n")
        self.assertEqual(E.every_way_in([sys.executable, died], self.good, skip=E.WAYS[:-1])[0]["wrong"], "was stopped by the computer, signal 11")

    def test_a_stack_trace_is_known_in_other_languages(self):
        for text, trace in (("Error: no\n    at main (/a/b.js:1:2)\n", True), ("TypeError: x\n    at file:///a.mjs:3:9\n", True), ("Exception in thread main\n\tat a.B.c(B.java:10)\n", True), ("goroutine 1 [running]:\n", True), ("thread 'main' panicked at src/main.rs:2\n", True),
                            ("toy: look at line 3, it's wrong\n", False), ("  at noon (or 12:00) it stops\n", False)):
            self.assertEqual(E.fell({"exit": 1, "out": b"", "err": text.encode()}) is not None, trace, text)

    def test_what_cannot_be_asked_is_refused(self):
        for args in (([],), (["no-such-command"],), ([sys.executable], "/not/there")):
            with self.assertRaises(E.Unusable):
                E.every_way_in(*args)
        for more in ({"skip": ("window",)}, {"asks": "at"}):
            with self.assertRaises(E.Unusable):
                self.go(**more)

    def test_from_a_terminal(self):
        run = lambda *a: subprocess.run([sys.executable, TOOL] + list(a), capture_output=True, text=True, cwd=self.home.name)
        self.go("deaf")
        plain, data = run("--good", self.good, "--", sys.executable, "toy.py"), run("--json", "--good", self.good, "--skip", "beside", "--", sys.executable, "toy.py")
        self.assertEqual((plain.returncode, data.returncode, json.loads(data.stdout)["bad"]), (3, 3, ["stranger"]))
        self.assertIn("DIDN'T stranger · said all's well", plain.stdout)
        self.assertIn("12 held, 2 didn't", plain.stdout)
        self.assertEqual((run().returncode, run("--no", "--", "x").returncode), (2, 2))
        self.go()
        self.assertEqual(run("--", sys.executable, "toy.py").returncode, 0)
        self.assertIn("EDGE: every-way-in", run("--help").stdout)

    def test_it_holds_at_every_way_in_itself(self):
        rows = E.every_way_in([sys.executable, TOOL])
        self.assertEqual([r["way"] for r in rows if r["wrong"]], [])


if __name__ == "__main__":
    unittest.main()
