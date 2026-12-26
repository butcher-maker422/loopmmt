#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""The battery for first-true. Every expected answer comes from a plain walk down the list or from the shape of the case,
never from the gift. Run: python3 test_first-true.py"""
import importlib.util
import json
import math
import os
import random
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
GIFT = os.path.join(HERE, "first-true.py")
spec = importlib.util.spec_from_file_location("first_true", GIFT)
gift = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gift)


def run(args, text="", **more):
    done = subprocess.run([sys.executable, GIFT, *args], input=text, capture_output=True, text=True, timeout=60, **more)
    return done.returncode, done.stdout, done.stderr


def lines(numbers):
    return "".join("%d\n" % i for i in numbers)


class TheSearch(unittest.TestCase):
    def test_it_finds_the_turn_wherever_it_is_in_every_length_to_sixty(self):
        for n in range(61):
            for turn in range(n + 1):
                found = gift.first_true(n, lambda i: i >= turn)
                self.assertEqual((found["first"], found["broke"]), (turn if turn < n else None, None), (n, turn))

    def test_it_takes_a_handful_of_looks_and_never_the_same_one_twice(self):
        for n in (2, 10, 100, 1000, 100000):
            worst = 0
            for turn in range(0, n + 1, max(1, n // 500)):
                asked = gift.first_true(n, lambda i: i >= turn)["asked"]
                self.assertEqual(len(asked), len(set(asked)))
                worst = max(worst, len(asked))
            self.assertLessEqual(worst, 3 * math.ceil(math.log2(n)) + 2, n)
        self.assertLessEqual(len(gift.first_true(1000, lambda i: i >= 377)["asked"]), 30)

    def test_a_list_that_breaks_the_rule_gets_no_answer_and_two_witnesses(self):
        says = [i in (2, 3, 4) or i >= 7 for i in range(9)]
        found = gift.first_true(9, says.__getitem__)
        self.assertIsNone(found["first"])
        yes, no = found["broke"]
        self.assertTrue(yes < no and says[yes] and not says[no])

    def test_a_yes_that_goes_away_again_is_not_called_never(self):
        for n in (2, 3, 8, 50):
            says = [i == n - 2 for i in range(n)]
            self.assertEqual(gift.first_true(n, says.__getitem__)["broke"], [n - 2, n - 1], n)

    def test_a_yes_on_the_first_line_alone_is_not_called_never_either(self):
        for n in range(2, 40):
            self.assertEqual(gift.first_true(n, lambda i: i == 0)["broke"], [0, n - 1], n)

    def test_the_walk_is_exact_on_every_pattern_of_ten(self):
        for bits in range(2 ** 10):
            says = [bool(bits >> i & 1) for i in range(10)]
            found = gift.first_true(10, says.__getitem__, walk=True)
            first = says.index(True) if True in says else None
            no = next((i for i in range(10) if first is not None and i > first and not says[i]), None)
            self.assertEqual((found["first"], found["broke"]), (first, None) if no is None else (None, [first, no]))
            self.assertEqual(found["asked"], list(range(10)))

    def test_the_share_of_twice_flipping_lists_it_notices_is_the_one_the_readme_prints(self):
        rng, noticed, right, trials = random.Random(20261225), 0, 0, 20000
        for _ in range(trials):
            a = rng.randrange(1, 60)
            b = a + rng.randrange(1, 20)
            c = min(99, b + rng.randrange(1, 20))
            says = [a <= i < b or i >= c for i in range(100)]
            found = gift.first_true(100, says.__getitem__)
            noticed += found["broke"] is not None
            right += found["first"] == a
        with open(os.path.join(HERE, "README.md"), encoding="utf-8") as fh:
            readme = " ".join(fh.read().split())
        self.assertIn("noticed %d in 100, was right anyway in %d, and named the wrong line without a word in %d" % (
            round(100 * noticed / trials), round(100 * right / trials),
            round(100 * (trials - noticed - right) / trials)), readme)

    def test_a_test_that_raises_stops_the_search(self):
        def test(i):
            raise gift.CannotTell("no")
        self.assertRaises(gift.CannotTell, gift.first_true, 5, test)


class TheCommandLine(unittest.TestCase):
    def test_the_record_names_the_line_its_number_and_the_one_before(self):
        code, out, err = run(["--", "test", "{}", "-ge", "377"], lines(range(1, 1001)))
        self.assertEqual((code, err), (0, ""))
        got = json.loads(out)
        self.assertLessEqual(got.pop("asked"), 30)
        self.assertEqual(got, {"before": "376", "broke": None, "first": "377", "line": 377, "lines": 1000})
        self.assertEqual(out, json.dumps(json.loads(out), sort_keys=True, separators=(",", ":")) + "\n")

    def test_never_yes_exits_1_and_no_lines_exits_1(self):
        code, out, _ = run(["--", "test", "{}", "-ge", "9"], lines(range(5)))
        self.assertEqual((code, json.loads(out)["first"]), (1, None))
        code, out, _ = run(["--", "test", "{}"], "\n\n")
        self.assertEqual((code, json.loads(out)), (1, {"asked": 0, "before": None, "broke": None, "first": None,
                                                       "line": None, "lines": 0}))

    def test_a_first_line_that_already_says_yes_has_nothing_before_it(self):
        code, out, _ = run(["--", "test", "{}", "-ge", "0"], lines(range(5)))
        self.assertEqual((code, json.loads(out)["first"], json.loads(out)["before"]), (0, "0", None))

    def test_flip_makes_a_failing_command_the_yes(self):
        code, out, _ = run(["--flip", "--", "test", "{}", "-lt", "30"], lines(range(100)))
        self.assertEqual((code, json.loads(out)["first"]), (0, "30"))

    def test_a_test_that_cannot_tell_stops_everything_and_prints_no_answer(self):
        for command in (["grep", "-q", "x", "/no/such/{}"], ["/no/such/program", "{}"], ["sh", "-c", "exit 125", "{}"],
                        ["sh", "-c", "kill -9 $$", "{}"]):
            for flip in ([], ["--flip"]):
                code, out, err = run([*flip, "--", *command], lines(range(5)))
                self.assertEqual((code, out), (2, ""), command)
                self.assertTrue(err.startswith("first-true: "), err)

    def test_a_broken_list_exits_3_and_names_two_lines_of_the_file(self):
        code, out, _ = run(["--", "grep", "-q", "y", "{}"], "", cwd=self.room({"a": "n", "b": "y", "c": "n"}))
        self.assertEqual(code, 1)            # an empty stdin is an empty list, whatever is in the folder
        code, out, _ = run(["--", "grep", "-q", "y", "{}"], "\na\n\nb\nc\n", cwd=self.room({"a": "n", "b": "y", "c": "n"}))
        self.assertEqual((code, json.loads(out)["broke"], json.loads(out)["line"]), (3, [4, 5], None))

    def test_line_numbers_are_the_files_own_and_a_windows_file_reads_the_same(self):
        text = "\r\n1\r\n\r\n2\r\n3\r\n"
        with tempfile.TemporaryDirectory() as room:
            path = os.path.join(room, "list.txt")
            with open(path, "w", encoding="utf-8", newline="") as fh:
                fh.write(text)
            for args, given in (([path], ""), ([], text), (["-"], text)):
                done = subprocess.run([sys.executable, GIFT, *args, "--", "test", "{}", "-ge", "2"],
                                      input=given.encode(), capture_output=True, timeout=60)
                got = json.loads(done.stdout)
                self.assertEqual((got["first"], got["line"], got["lines"], got["before"]), ("2", 4, 3, "1"), args)

    def test_a_line_is_only_ever_an_argument(self):
        with tempfile.TemporaryDirectory() as room:
            hostile = "$(touch pwned); touch pwned; `touch pwned`"
            code, out, _ = run(["--", "test", "{}", "=", hostile], "x\n%s\n" % hostile, cwd=room)
            self.assertEqual((code, json.loads(out)["first"]), (0, hostile))
            self.assertEqual(os.listdir(room), [])

    def test_every_pair_of_braces_is_filled_and_the_commands_own_output_is_thrown_away(self):
        code, out, _ = run(["--", "sh", "-c", 'echo noise; cat; test "$1" = "$2"', "sh", "7-{}", "{}-{}"], "6\n7\n")
        self.assertEqual(out.count("\n"), 1)
        self.assertEqual((code, json.loads(out)["first"]), (0, "7"))

    def test_the_walk_asks_every_line(self):
        code, out, _ = run(["--walk", "--", "test", "{}", "-ge", "30"], lines(range(50)))
        self.assertEqual((code, json.loads(out)["asked"], json.loads(out)["first"]), (0, 50, "30"))

    def test_bad_usage_exits_2_and_says_why_in_one_line(self):
        for args in (["test", "{}"], ["--"], ["--", "true"], ["--", "{}"], ["--what", "--", "test", "{}"],
                     ["a", "b", "--", "test", "{}"], ["/no/such/list", "--", "test", "{}"]):
            code, out, err = run(args, "1\n")
            self.assertEqual((code, out, err.count("\n")), (2, "", 1), args)

    def test_a_list_that_is_not_text_is_refused(self):
        done = subprocess.run([sys.executable, GIFT, "--", "test", "{}"], input=b"\xff\xfe\n", capture_output=True, timeout=60)
        self.assertEqual((done.returncode, done.stdout), (2, b""))

    def test_the_selftest_is_green_and_help_prints_the_edge(self):
        self.assertEqual(run(["--selftest"])[:2], (0, "SELFTEST GREEN\n"))
        code, out, _ = run(["--help"])
        self.assertEqual(code, 0)
        self.assertIn("it cannot see a flip between its looks", " ".join(out.split()))
        self.assertEqual(run([])[0], 2)

    @staticmethod
    def room(files):
        where = tempfile.mkdtemp()
        for name, body in files.items():
            with open(os.path.join(where, name), "w", encoding="utf-8") as fh:
                fh.write(body)
        return where


if __name__ == "__main__":
    unittest.main()
