#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""python3 test_who-noticed.py: exit 0 all hold, 1 one doesn't"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "who-noticed.py")
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("who_noticed", TOOL)
W = importlib.util.module_from_spec(spec)
spec.loader.exec_module(W)

AGE = "def grown(n):\n    return n >= 18\n\n\ndef half(n):\n    return n / 2\n"
TESTS = "import age\nassert age.grown(18)\nassert not age.grown(17)\n"
EDGE = {"id": "edge", "find": ">=", "replace": ">", "why": "eighteen isn't grown"}
HALF = {"id": "half", "find": "/ 2", "replace": "/ 3", "why": "half is a third"}
RUN = [sys.executable, "tests.py"]


class Noticed(unittest.TestCase):
    def setUp(self):
        self.home = tempfile.TemporaryDirectory()
        self.addCleanup(self.home.cleanup)
        self.put("age.py", AGE)
        self.put("tests.py", TESTS)

    def put(self, name, text):
        path = os.path.join(self.home.name, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as out:
            out.write(text)
        return path

    def go(self, breaks, command=None, **more):
        return W.who_noticed(breaks, "age.py", command or RUN, self.home.name, **dict({"seconds": 20}, **more))

    def test_what_is_tested_is_noticed_and_what_is_not_gets_by(self):
        got = self.go([EDGE, HALF])
        self.assertEqual((got["noticed"], got["missed"], got["broken"]), (["edge"], ["half"], None))

    def test_your_own_files_are_never_written(self):
        look = lambda: {n: os.stat(os.path.join(self.home.name, n)).st_mtime_ns for n in sorted(os.listdir(self.home.name))}
        was = look()
        self.go([EDGE, HALF], at_once=2)
        self.assertEqual(look(), was)

    def test_one_break_is_out_before_the_next_goes_in(self):
        self.put("tests.py", "import age\nassert age.grown(18) or age.half(6) == 3\n")
        self.assertEqual(self.go([EDGE, HALF])["missed"], ["edge", "half"])

    def test_many_quick_breaks_of_one_length_are_each_judged_by_their_own(self):
        self.put("age.py", "n = 5\n")
        self.put("tests.py", "import age\nassert age.n in (5, 2, 4, 6, 8)\n")
        kept = {k: os.environ.pop(k) for k in ("PYTHONDONTWRITEBYTECODE", "PYTHONPYCACHEPREFIX") if k in os.environ}
        self.addCleanup(os.environ.update, kept)
        got = self.go([{"id": str(k), "find": "5", "replace": str(k)} for k in range(10) if k != 5])
        self.assertEqual((got["missed"], got["noticed"]), (["2", "4", "6", "8"], ["0", "1", "3", "7", "9"]))

    def test_the_answer_is_the_same_however_many_go_at_once(self):
        breaks = [EDGE, HALF, dict(HALF, id="third", replace="/ 4")]
        self.assertEqual(self.go(breaks), self.go(breaks, at_once=8))

    def test_tests_that_already_fail_are_said_and_nothing_is_tried(self):
        self.put("tests.py", "raise SystemExit(1)\n")
        got = self.go([EDGE])
        self.assertEqual((got["broken"], got["noticed"]), ("failing", []))

    def test_a_break_that_never_comes_back_is_noticed_by_the_clock_and_said_to_be(self):
        self.put("age.py", "n = 3\nwhile n > 0:\n    n -= 1\n")
        self.put("tests.py", "import age\n")
        self.assertEqual(self.go([{"id": "up", "find": "-=", "replace": "+="}], seconds=1.5)["late"], ["up"])

    def test_what_the_tests_started_does_not_outlive_them(self):
        mark = os.path.join(self.home.name, "alive")
        self.put("tests.py", "import subprocess, sys, age\nif not age.grown(18):\n    subprocess.Popen([sys.executable, '-c', \"import time; time.sleep(2.5); open(%r, 'w')\"])\n    import time; time.sleep(30)\n" % mark)
        self.assertEqual(self.go([EDGE], seconds=1.2)["late"], ["edge"])
        time.sleep(2.5)
        self.assertFalse(os.path.exists(mark))

    def test_a_break_said_to_change_nothing_is_no_hole_and_is_told_on_if_it_does(self):
        got = self.go([dict(HALF, same=True), dict(EDGE, same=True)])
        self.assertEqual((got["same"], got["wrong"], got["missed"]), (["half"], ["edge"], []))

    def test_a_list_that_cannot_be_used_is_refused_before_anything_runs(self):
        for breaks, word in (([], "no breaks"), ([dict(EDGE, find="n")], "more than once"), ([dict(EDGE, find="zebra")], "nowhere"), ([EDGE, dict(HALF, id="edge")], "two breaks"), ([{"id": "x"}], "needs"), ([dict(EDGE, find="")], "needs")):
            with self.assertRaises(W.Unusable) as got:
                self.go(breaks, ["no-such-command"])
            self.assertIn(word, str(got.exception))
        with self.assertRaises(W.Unusable):
            self.go([EDGE], ["no-such-command"])
        for file in ("../age.py", "/etc/hosts", "nothing.py"):
            with self.assertRaises(W.Unusable):
                W.who_noticed([EDGE], file, RUN, self.home.name)

    def test_a_place_that_overlaps_itself_is_two_places(self):
        self.put("age.py", "s = 'aaa'\n")
        self.put("tests.py", "import age\n")
        with self.assertRaises(W.Unusable):
            self.go([{"id": "a", "find": "aa", "replace": "b"}])

    def test_what_is_shared_is_linked_and_history_stays_home(self):
        self.put("node_modules/big.txt", "x")
        self.put(".git/config", "x")
        self.put("tests.py", "import os, age\nassert os.path.islink('node_modules') and os.path.exists('node_modules/big.txt') and not os.path.exists('.git')\nassert age.grown(18)\n")
        self.assertEqual(self.go([EDGE])["noticed"], ["edge"])

    def test_from_a_terminal(self):
        sheet = self.put("breaks.json", json.dumps({"file": "age.py", "faults": [EDGE, HALF]}))
        run = lambda *a: subprocess.run([sys.executable, TOOL, sheet, "--in", self.home.name] + list(a), capture_output=True, text=True)
        plain, data = run("--", *RUN), run("--json", "--", *RUN)
        self.assertEqual((plain.returncode, data.returncode, json.loads(data.stdout)["missed"]), (3, 3, ["half"]))
        self.assertIn("GOT BY    half · half is a third", plain.stdout)
        self.assertIn("1 noticed, 1 got by", plain.stdout)
        self.assertEqual(run().returncode, 2)
        self.put("tests.py", TESTS + "assert age.half(6) == 3\n")
        self.assertEqual(run("--", *RUN).returncode, 0)
        self.put("tests.py", "assert False\n")
        self.assertEqual(run("--", *RUN).returncode, 1)
        self.assertIn("EDGE: who-noticed", subprocess.run([sys.executable, TOOL, "--help"], capture_output=True, text=True).stdout)


if __name__ == "__main__":
    unittest.main()
