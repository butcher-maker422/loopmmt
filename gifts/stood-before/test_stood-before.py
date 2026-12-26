#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""The battery for stood-before. Expected answers come from the shape of each small repository, worked out by hand or by
counting, never from the gift. Run: python3 test_stood-before.py"""
import importlib.util
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
GIFT = os.path.join(HERE, "stood-before.py")
spec = importlib.util.spec_from_file_location("stood_before", GIFT)
gift = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gift)


class TheRule(unittest.TestCase):
    def test_a_file_left_alone_may_stand_and_a_touched_one_may_not(self):
        why = gift.stood_before({"a": "1", "b": "2"}, {"a": "1", "b": "3"})
        self.assertEqual([why("a"), why("b")], [None, "changed"])

    def test_a_new_file_is_new(self):
        self.assertEqual(gift.stood_before({"a": "1"}, {"a": "1", "b": "2"})("b"), "new")

    def test_a_file_moved_whole_may_stand(self):
        self.assertIsNone(gift.stood_before({"a": "1"}, {"b": "1"})("b"))

    def test_a_copy_may_not_stand_and_the_file_it_came_from_still_may(self):
        why = gift.stood_before({"a": "1"}, {"a": "1", "b": "1"})
        self.assertEqual([why("a"), why("b")], [None, "copied"])

    def test_twins_that_move_together_both_stand(self):
        why = gift.stood_before({"x/a": "1", "x/b": "1"}, {"y/a": "1", "y/b": "1"})
        self.assertEqual([why("y/a"), why("y/b")], [None, None])

    def test_one_that_moved_and_one_that_was_copied_are_both_copies(self):
        why = gift.stood_before({"a": "1"}, {"b": "1", "c": "1"})
        self.assertEqual([why("b"), why("c")], ["copied", "copied"])

    def test_an_old_file_given_another_old_files_bytes_was_changed(self):
        self.assertEqual(gift.stood_before({"a": "1", "b": "2"}, {"b": "1"})("b"), "changed")

    def test_a_file_that_is_not_there_is_missing_and_never_none(self):
        self.assertEqual(gift.stood_before({"a": "1"}, {})("a"), "missing")

    def test_old_bytes_never_stand_in_more_places_than_they_did(self):
        dice = random.Random(20261225)
        for _ in range(3000):
            before, now = ({p: dice.choice("123") for p in "abcdef" if dice.random() < 0.6} for _ in range(2))
            why = gift.stood_before(before, now)
            for blob in "123":
                standing = [p for p in now if now[p] == blob and why(p) is None]
                self.assertLessEqual(len(standing), sum(b == blob for b in before.values()), (before, now))


class Town(unittest.TestCase):
    """A small repository: a day, and what was built after it."""

    def setUp(self):
        self.room = os.path.realpath(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.room, True)
        self.git("init", "-q")
        self.write("old.py", "old\n"); self.write("touched.py", "was\n"); self.write("sub/deep.py", "deep\n")
        self.commit(); self.git("tag", "day")
        self.write("touched.py", "is\n"); self.write("new.py", "new\n")
        self.commit()

    def git(self, *words):
        return subprocess.run(["git", "-C", self.room, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.hooksPath=" + os.devnull, *words],
                              check=True, capture_output=True, text=True).stdout

    def commit(self):
        self.git("add", "-A"); self.git("commit", "-q", "-m", "x")

    def write(self, path, words):
        whole = os.path.join(self.room, path)
        os.makedirs(os.path.dirname(whole), exist_ok=True)
        with open(whole, "w", encoding="utf-8", newline="") as fh:
            fh.write(words)

    def run_gift(self, *args, text="", where=""):
        done = subprocess.run([sys.executable, GIFT, *args], input=text, capture_output=True, text=True, timeout=60, cwd=os.path.join(self.room, where))
        return done.returncode, done.stdout, done.stderr


class TheFilter(Town):
    ALL = "old.py:1: a\ntouched.py:1: b\nnew.py:1: c\n"

    def test_it_passes_on_what_is_yours_and_counts_the_rest(self):
        code, out, err = self.run_gift("--since", "day", text=self.ALL)
        self.assertEqual((code, out), (1, "touched.py:1: b\nnew.py:1: c\n"))
        self.assertEqual(err, "stood-before: 2 to fix (1 changed, 1 new); 1 stood before day; 0 can't tell; 0 lines passed over\n")

    def test_nothing_to_fix_is_exit_0(self):
        code, out, _err = self.run_gift("--since", "day", text="old.py:1: a\n")
        self.assertEqual((code, out), (0, ""))

    def test_standing_prints_the_others(self):
        code, out, _err = self.run_gift("--since", "day", "--standing", text=self.ALL)
        self.assertEqual((code, out), (1, "old.py:1: a\n"))

    def test_json_says_why(self):
        code, out, _err = self.run_gift("--since", "day", "--json", text=self.ALL + "Done.\n")
        self.assertEqual((code, json.loads(out)), (1, {
            "at": None, "since": "day", "findings": 3, "stand": 1, "passed_over": 1, "cannot_tell": [],
            "fix": [{"line": 2, "path": "touched.py", "why": "changed"}, {"line": 3, "path": "new.py", "why": "new"}]}))

    def test_a_finding_about_a_file_that_is_gone_is_exit_2_and_the_rest_is_still_said(self):
        code, out, err = self.run_gift("--since", "day", text="gone.py:1: x\nnew.py:1: c\n")
        self.assertEqual((code, out), (2, "new.py:1: c\n"))
        self.assertIn("can't tell about line 1: it names no file that is here now", err)

    def test_a_file_named_further_in_is_never_passed_over(self):
        for text in ("F401 unused\n --> new.py:1:8\n", "error in new.py:1:8\n", "error at (new.py:1)\n"):
            code, out, err = self.run_gift("--since", "day", text=text)
            self.assertEqual((code, out), (2, ""), text)
            self.assertIn("one finding to a line", err)

    def test_an_indented_line_goes_with_the_finding_above_it(self):
        text = "old.py:1: a\n    code a\nnew.py:1: c\n    code c, not old.py:9\n"
        self.assertEqual(self.run_gift("--since", "day", text=text)[1], "new.py:1: c\n    code c, not old.py:9\n")
        self.assertEqual(self.run_gift("--since", "day", "--standing", text=text)[1], "old.py:1: a\n    code a\n")

    def test_what_is_under_a_line_it_cannot_tell_about_goes_nowhere(self):
        code, out, err = self.run_gift("--since", "day", text="new.py:1: c\ngone.py:1: x\n    code x\n")
        self.assertEqual((code, out), (2, "new.py:1: c\n"))
        self.assertIn("0 lines passed over", err)

    def test_what_is_under_a_banner_is_passed_over_with_it(self):
        code, _out, err = self.run_gift("--since", "day", text="Summary\n  all good\n")
        self.assertEqual(code, 0)
        self.assertIn("2 lines passed over", err)

    def test_a_last_line_with_no_line_end_gets_one(self):
        self.assertEqual(self.run_gift("--since", "day", text="new.py:1: c")[1], "new.py:1: c\n")

    def test_bytes_that_are_not_utf_8_go_through_untouched(self):
        done = subprocess.run([sys.executable, GIFT, "--since", "day"], input=b"new.py:1: caf\xe9\n", capture_output=True, cwd=self.room, timeout=60)
        self.assertEqual((done.returncode, done.stdout), (1, b"new.py:1: caf\xe9\n"))


class TheDisk(Town):
    def test_a_change_you_have_not_committed_is_a_change_and_taking_it_back_undoes_it(self):
        self.write("old.py", "mid-edit\n")
        self.assertEqual(self.run_gift("--since", "day", text="old.py:1: a\n")[0], 1)
        self.write("old.py", "old\n")
        self.assertEqual(self.run_gift("--since", "day", text="old.py:1: a\n")[0], 0)

    def test_at_reads_the_commit_and_not_the_disk(self):
        self.write("old.py", "mid-edit\n")
        self.assertEqual(self.run_gift("--since", "day", "--at", "HEAD", text="old.py:1: a\n")[0], 0)

    def test_the_day_can_be_any_commit(self):
        self.assertEqual(self.run_gift("--since", "HEAD", text="touched.py:1: b\n")[0], 0)

    def test_paths_from_a_folder_inside_and_from_the_root_of_the_disk(self):
        for path in ("deep.py", "./deep.py", "../sub/deep.py", os.path.join(self.room, "sub", "deep.py")):
            code, _out, err = self.run_gift("--since", "day", text=path + ":1: x\n", where="sub")
            self.assertEqual(code, 0, (path, err))
            self.assertIn("1 stood before", err)

    def test_a_path_outside_the_repository_is_not_guessed_at(self):
        for path in ("../elsewhere.py", "../new.py", "/new.py"):
            self.assertEqual(self.run_gift("--since", "day", text=path + ":1: x\n")[:2], (2, ""), path)

    def test_it_writes_nothing_in_the_repository(self):
        self.write("old.py", "mid-edit\n")
        def picture():
            return {os.path.join(top, name): os.stat(os.path.join(top, name)).st_mtime_ns for top, _d, names in os.walk(self.room) for name in names}
        was = picture()
        self.run_gift("--since", "day", text="old.py:1: a\nnew.py:1: c\n")
        self.assertEqual(picture(), was)


class TheCheckItRuns(Town):
    def check(self, words, code, *options, err=""):
        script = "import sys; sys.stdout.write(%r); sys.stderr.write(%r); sys.exit(%d)" % (words, err, code)
        return self.run_gift("--since", "day", *options, "--", sys.executable, "-c", script)

    def test_a_check_that_found_something(self):
        self.assertEqual(self.check("old.py:1: a\nnew.py:1: c\n", 1)[:2], (1, "new.py:1: c\n"))

    def test_a_check_that_broke_is_never_a_clean_day(self):
        code, out, err = self.check("", 2)
        self.assertEqual((code, out), (2, ""))
        self.assertIn("the check broke (exit 2)", err)
        self.assertIn("--ok 0,1,2", err)

    def test_ok_says_which_exits_are_fine(self):
        self.assertEqual(self.check("old.py:1: a\n", 2, "--ok", "0,1,2")[0], 0)

    def test_a_check_that_says_yes_and_names_nothing_is_not_clean(self):
        for words in ("", "1 error\n"):
            code, _out, err = self.check(words, 1)
            self.assertEqual(code, 2, words)
            self.assertIn("exited 1", err)

    def test_a_check_that_is_not_there(self):
        code, _out, err = self.run_gift("--since", "day", "--", "no-such-check-anywhere")
        self.assertEqual(code, 2)
        self.assertIn("could not start the check", err)

    def test_the_checks_own_words_on_stderr_are_not_swallowed(self):
        self.assertIn("a warning", self.check("", 0, err="a warning\n")[2])


class WhatItRefuses(Town):
    def refused(self, says, *args, **more):
        code, out, err = self.run_gift(*args, **more)
        self.assertEqual((code, out), (2, ""), err)
        self.assertIn(says, err)

    def test_a_day_git_does_not_know(self):
        self.refused("git knows no commit called nope", "--since", "nope")

    def test_a_day_that_is_an_option(self):
        self.refused("is an option, not a commit", "--since=--all")

    def test_a_shallow_copy_says_what_to_do(self):
        short = os.path.join(self.room, "short")
        self.git("clone", "-q", "--depth", "1", "file://" + self.room, short)
        self.refused("shallow", "--since", "day", where="short")

    def test_bad_usage(self):
        for args in (["--since", "day", "--json", "--standing"], ["--nope"], ["--since", "day", "--ok", "x"], ["--since", "day", "--"],
                     ["--since", "day", "no-such-file.txt"], ["--since", "day", "old.py", "--", "true"]):
            self.assertEqual(self.run_gift(*args)[0], 2, args)

    def test_outside_any_repository(self):
        with tempfile.TemporaryDirectory() as nowhere:
            done = subprocess.run([sys.executable, GIFT, "--since", "day"], input="", capture_output=True, text=True, cwd=nowhere, timeout=60,
                                  env=dict(os.environ, GIT_CEILING_DIRECTORIES=os.path.dirname(os.path.realpath(nowhere))))
            self.assertEqual(done.returncode, 2)


class WhatItSaysOfItself(unittest.TestCase):
    def test_help_and_the_selftest(self):
        said = subprocess.run([sys.executable, GIFT, "--help"], capture_output=True, text=True, timeout=60)
        self.assertEqual(said.returncode, 0)
        self.assertIn("PRINTED EDGE", said.stdout)
        self.assertEqual(subprocess.run([sys.executable, GIFT], capture_output=True, timeout=60).returncode, 2)
        done = subprocess.run([sys.executable, GIFT, "--selftest"], capture_output=True, text=True, timeout=60)
        self.assertEqual((done.returncode, done.stdout), (0, "SELFTEST GREEN\n"))

    def test_the_card_and_the_help_print_the_same_edge(self):
        readme = os.path.join(HERE, "README.md")
        flat = lambda text: re.sub(r"\s+", " ", text)
        with open(readme, encoding="utf-8") as fh:
            edge = re.search(r"\*\*Printed edge:\*\* \*(.*?)\*", flat(fh.read())).group(1)
        self.assertIn(edge, flat(gift.__doc__))


if __name__ == "__main__":
    unittest.main()
