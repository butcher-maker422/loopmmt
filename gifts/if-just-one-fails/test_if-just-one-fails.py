#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""python3 test_if-just-one-fails.py: exit 0 all hold, 1 one doesn't"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "if-just-one-fails.py")
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("if_just_one_fails", TOOL)
F = importlib.util.module_from_spec(spec)
spec.loader.exec_module(F)

# `shelf` counts the jars on a shelf. Three scripts add up two shelves
SHELF = "#!/bin/sh\ncase \"$1\" in top) echo 4;; low) echo 3;; *) echo 0;; esac\n"
CARELESS = "a=$(shelf top); b=$(shelf low 'at the back'); echo $((a + b)) jars\n"
CAREFUL = "a=$(shelf top) || exit 7; b=$(shelf low) || exit 7; echo $((a + b)) jars\n"
STUBBORN = "a=$(shelf top || shelf top); b=$(shelf low || shelf low); echo $((a + b)) jars\n"


def fake(answers, code=0):
    """a script that isn't one: answers(nth) -> (left, said, calls)"""
    return lambda nth: answers(nth) if nth else (code, b"7", [["top"], ["low"]])


class Judging(unittest.TestCase):
    def test_a_wrong_answer_with_a_straight_face_is_a_lie(self):
        got = F.if_just_one_fails(fake(lambda n: (0, b"3", [["top"], ["low"]])))
        self.assertEqual([r["as"] for r in got["calls"]], ["lied", "lied"])
        self.assertEqual(F.left_with(got), 3)

    def test_leaving_with_trouble_is_owning_up_and_the_same_answer_is_fine(self):
        got = F.if_just_one_fails(fake(lambda n: (7, b"", [["top"]]) if n == 1 else (0, b"7", [["top"], ["low"], ["low"]])))
        self.assertEqual([(r["call"], r["words"], r["left"], r["as"]) for r in got["calls"]], [(1, ["top"], 7, "owned up"), (2, ["low"], 0, "same")])
        self.assertEqual(F.left_with(got), 0)

    def test_a_check_that_says_found_one_when_it_could_not_look_is_lying(self):
        # on a good day it leaves with 1, meaning it found something
        self.assertEqual(F.judged((1, b"7", []), 1, b"3", ()), "lied")
        self.assertEqual(F.judged((1, b"7", []), 0, b"7", ()), "lied")
        self.assertEqual(F.judged((1, b"7", []), 5, b"", ()), "owned up")

    def test_when_you_say_what_trouble_is_nothing_else_will_do(self):
        self.assertEqual([F.judged((0, b"7", []), code, b"", (4, 5)) for code in (4, 5, 1, 0)], ["owned up", "owned up", "lied", "lied"])

    def test_a_script_that_is_not_the_same_twice_cannot_be_judged(self):
        said = iter(range(9))
        got = F.if_just_one_fails(lambda n: (0, b"%d" % next(said), [["top"]]))
        self.assertEqual((got["cant_tell"], got["calls"]), ("two runs with nothing failing don't agree", []))
        self.assertEqual(F.left_with(got), 4)

    def test_nothing_failed_is_no_pass(self):
        got = F.if_just_one_fails(lambda n: (0, b"", []))
        self.assertIn("nothing was failed", got["cant_tell"])

    def test_one_run_that_spoils_the_next_is_found_out(self):
        got = F.if_just_one_fails(fake(lambda n: (0, b"7", [["top"]])))
        self.assertIn("run 2 asked for something else", got["cant_tell"])
        self.assertEqual(got["calls"], [])


class Scripts(unittest.TestCase):
    def go(self, script, *more, tool="shelf", shelf=SHELF, command=None):
        with tempfile.TemporaryDirectory() as room:
            for name, text in (("shelf", shelf), ("count.sh", script)):
                with open(os.path.join(room, name), "w") as out:
                    out.write(text)
                os.chmod(os.path.join(room, name), 0o755)
            env = dict(os.environ, PATH=room + os.pathsep + os.environ["PATH"])
            r = subprocess.run([sys.executable, "-B", TOOL, tool, *more, "--"] + (["sh", "count.sh"] if command is None else command), cwd=room, env=env, capture_output=True, text=True, timeout=120)
            return r.returncode, r.stdout, r.stderr, sorted(os.listdir(room))

    def test_the_careless_one(self):
        code, said, _, left = self.go(CARELESS)
        self.assertEqual((code, said.splitlines()), (3, ["  call 1 · shelf top · LIED. It left with 0 and said something else", "  call 2 · shelf low at the back · LIED. It left with 0 and said something else"]))
        self.assertEqual(left, ["count.sh", "shelf"])

    def test_the_careful_one(self):
        code, said, _, _ = self.go(CAREFUL, "--json")
        self.assertEqual((code, json.loads(said)), (0, {"left": 0, "calls": [{"call": 1, "words": ["top"], "left": 7, "as": "owned up"}, {"call": 2, "words": ["low"], "left": 7, "as": "owned up"}], "cant_tell": None}))

    def test_the_one_that_tries_again_and_only_one_call_ever_fails(self):
        code, said, _, _ = self.go(STUBBORN)
        self.assertEqual((code, said.count("the same answer as ever")), (0, 2))

    def test_words_with_spaces_and_line_breaks_are_kept_apart(self):
        said = json.loads(self.go("shelf 'top one' '' 'a\nb' || exit 9\n", "--json")[1])
        self.assertEqual(said["calls"][0]["words"], ["top one", "", "a\nb"])

    def test_what_the_failed_call_leaves_with_is_yours(self):
        script = "shelf top > /dev/null; echo left with $?; [ $? = 0 ] || exit 1\n"
        self.assertEqual(json.loads(self.go(script, "--leave", "28", "--json")[1])["calls"][0]["as"], "lied")
        self.assertEqual(self.go("shelf top; s=$?; [ $s = 28 ] && exit 5; exit 0\n", "--leave", "28")[1].strip(), "call 1 · shelf top · owned up, and left with 5")

    def test_one_that_waits_forever_is_given_up_on(self):
        code, said, _, _ = self.go("until shelf top; do sleep 100; done\n", "--wait", "1")
        self.assertEqual((code, said.strip()), (3, "call 1 · shelf top · HUNG. It never came back"))

    def test_stopping_it_stops_what_it_was_running(self):
        with tempfile.TemporaryDirectory() as room:
            note = os.path.join(room, "pid")
            ran = subprocess.Popen([sys.executable, "-B", TOOL, "sh", "--", sys.executable, "-c", "import os, sys, time; open(sys.argv[1] + '.part', 'w').write(str(os.getpid())); os.rename(sys.argv[1] + '.part', sys.argv[1]); time.sleep(100)", note], stderr=subprocess.DEVNULL)
            for _ in range(400):
                if os.path.exists(note):
                    break
                time.sleep(0.05)
            ran.terminate()
            self.assertEqual(ran.wait(20), 143)
            with open(note) as held, self.assertRaises(ProcessLookupError):
                os.kill(int(held.read()), 0)

    def test_calls_made_by_something_it_calls_count_too(self):
        self.assertEqual(json.loads(self.go("sh -c 'shelf top || exit 4' || exit 6\n", "--json")[1])["calls"][0]["left"], 6)

    def test_the_tools_it_counts_with_can_be_failed_themselves(self):
        self.assertEqual(self.go("n=$(printf abc | wc -c) || exit 3; echo $n\n", tool="wc")[0], 0)

    def test_asked_wrongly(self):
        for more in (dict(tool="no-such-thing"), dict(tool="./shelf"), dict(command=[]), dict(command=["./not-here"])):
            code, said, why, _ = self.go(CAREFUL, **more)
            self.assertEqual((code, said, why.startswith("if-just-one-fails: ")), (2, "", True), more)
        self.assertEqual(self.go(CAREFUL, "--leave", "0")[0], 2)


if __name__ == "__main__":
    unittest.main()
