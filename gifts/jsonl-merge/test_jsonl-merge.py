#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""The battery for jsonl-merge. Standard library only; the two git tests are passed over where there is no git."""
import importlib.util
import itertools
import json
import os
import random
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
GIFT = os.path.join(HERE, "jsonl-merge.py")
_spec = importlib.util.spec_from_file_location("jsonl_merge", GIFT)
J = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(J)


def row(name, v=1):
    return json.dumps({"id": name, "v": v}) + "\n"


def table(rows):
    return "".join(row(name, v) for name, v in rows)


def values(text):
    return {r["id"]: r["v"] for r in map(json.loads, text.splitlines())}


A, B, C, D = (row(x) for x in "abcd")


class TheRows(unittest.TestCase):
    def test_two_sides_that_each_add_a_row_both_land(self):
        self.assertEqual(J.merge(A, A + B, A + C), (A + B + C, []))

    def test_every_pair_of_things_two_sides_can_do_to_one_row(self):
        """The whole table: None is no row. The expected answer is worked out here from the rule, not from the program."""
        for was, mine, yours in itertools.product((None, 1, 2, 3), repeat=3):
            keep = [("k", 0), ("z", 0)]
            side = lambda v, extra: table(keep[:1] + ([("r", v)] if v else []) + keep[1:] + extra)
            text, clash = J.merge(side(was, []), side(mine, [("m", 9)]), side(yours, [("y", 9)]))
            changed = {v for v in (mine, yours) if v != was}
            if len(changed) > 1:
                self.assertEqual([key for key, _ in clash], ['"r"'], (was, mine, yours))
                continue
            self.assertEqual(clash, [], (was, mine, yours))
            want = {"k": 0, "z": 0, "m": 9, "y": 9}
            end = changed.pop() if changed else was
            want.update({"r": end} if end else {})
            self.assertEqual(values(text), want, (was, mine, yours))

    def test_each_kind_of_conflict_says_which_it_is(self):
        two, three = row("a", 2), row("a", 3)
        for was, mine, yours, words in ((A, two, three, "changed two ways"), (B, B + two, B + three, "added on both sides, and not alike"),
                                        (A + B, two + B, B, "changed by us and removed by them"), (A + B, B, two + B, "removed by us and changed by them")):
            self.assertEqual(J.merge(was, mine, yours)[1], [('"a"', words)])

    def test_a_conflict_is_marked_around_its_row_alone(self):
        text, clash = J.merge(A + B, row("a", 2) + B + C, row("a", 3) + B + D)
        self.assertEqual(text, "<<<<<<< ours\n" + row("a", 2) + "||||||| base\n" + A + "=======\n" + row("a", 3) + ">>>>>>> theirs\n" + B + C + D)
        self.assertEqual(len(clash), 1)

    def test_a_side_without_the_row_shows_nothing_between_its_marks(self):
        text, _ = J.merge(A + B, B, row("a", 2) + B)
        self.assertEqual(text, "<<<<<<< ours\n||||||| base\n" + A + "=======\n" + row("a", 2) + ">>>>>>> theirs\n" + B)

    def test_order_is_ours_and_a_new_row_stands_where_it_stood(self):
        self.assertEqual(J.merge(A + B, A + B + D, A + C + B)[0], A + C + B + D)
        self.assertEqual(J.merge(A + B, A + D + B, A + C + B)[0], A + D + C + B, "ours first in the same place")
        self.assertEqual(J.merge(A, A + B, C + A)[0], C + A + B, "above the first row too")
        self.assertEqual(J.merge(A, B + A, C + A)[0], B + C + A)
        self.assertEqual(J.merge(A + B, B + A, A + B + C)[0], B + C + A, "a row we moved keeps our place, and the new one follows the row it followed")

    def test_a_row_they_only_moved_stays_where_ours_has_it(self):
        self.assertEqual(J.merge(A + B, A + B + C, B + A), (A + B + C, []))

    def test_a_new_row_after_a_row_we_removed_follows_the_one_before_it(self):
        self.assertEqual(J.merge(A + B + C, A + C, A + B + D + C)[0], A + D + C)

    def test_every_line_that_comes_out_is_a_line_that_went_in(self):
        mine, yours = '{ "v" : 2,"id":"a" }\n', '{"id":"b",  "v":[1,  2]}\r\n'
        self.assertEqual(J.merge(A, mine, A + yours)[0], mine + yours)

    def test_spacing_and_the_order_of_names_are_no_change(self):
        same = '{"v":1,   "id":"a"}\n'
        self.assertEqual(J.merge(A, same + B, row("a", 5) + C), (row("a", 5) + B + C, []))
        self.assertEqual(J.merge(A, same + B, A + C)[0], same + B + C, "and ours' spelling is the one that's kept")

    def test_numbers_are_what_was_written(self):
        one, dot = '{"id":"a","v":1}\n', '{"id":"a","v":1.0}\n'
        self.assertEqual(J.merge(one, dot + B, '{"id":"a","v":2}\n' + C)[1], [('"a"', "changed two ways")])
        self.assertEqual(J.merge("", '{"id":1}\n', '{"id":"1"}\n'), ('{"id":1}\n{"id":"1"}\n', []))
        big = '{"id":%s}\n' % ("9" * 6000)
        self.assertEqual(J.merge("", big, big + A)[0], big + A)
        self.assertNotEqual(J.merge(A, '{"id":"a","v":true}\n', '{"id":"a","v":1}\n' + B)[0], A + B)

    def test_a_line_separator_inside_a_string_is_not_a_new_line(self):
        odd = '{"id":"a\u2028b","v":"\u0085"}\n'
        self.assertEqual(J.merge(A, A + odd, A + B)[0], A + odd + B)

    def test_blank_lines_go_and_a_last_line_gets_its_end(self):
        self.assertEqual(J.merge(A, A + "\n \n" + B.rstrip("\n"), A + C)[0], A + B + C)

    def test_a_file_may_be_empty(self):
        self.assertEqual(J.merge("", A, B), (A + B, []))
        self.assertEqual(J.merge(A, "", A + B)[0], B)
        self.assertEqual(J.merge(A + B, A, B), ("", []))

    def test_the_key_can_be_another_field(self):
        x, y = '{"seq":1}\n', '{"seq":2}\n'
        self.assertEqual(J.merge("", x, y, key="seq")[0], x + y)


class TheLaws(unittest.TestCase):
    def random_three(self, rng):
        base = [(n, rng.randrange(3)) for n in rng.sample("abcdefgh", rng.randrange(7))]

        def side():
            out = [(n, rng.randrange(3) if rng.random() < .3 else v) for n, v in base if rng.random() > .2]
            for n in rng.sample("abcdefghijkl", rng.randrange(4)):
                if n not in dict(out):
                    out.insert(rng.randrange(len(out) + 1), (n, rng.randrange(3)))
            return table(out)
        return table(base), side(), side()

    def test_four_thousand_random_merges_keep_the_laws(self):
        rng, clashes = random.Random(20261226), 0
        for _ in range(4000):
            base, ours, theirs = self.random_three(rng)
            text, clash = J.merge(base, ours, theirs)
            back, clash_back = J.merge(base, theirs, ours)
            self.assertEqual({k for k, _ in clash}, {k for k, _ in clash_back}, "who is ours doesn't decide what's a conflict")
            clashes += bool(clash)
            if clash:
                continue
            self.assertEqual(values(text), values(back), "nor what comes out")
            self.assertEqual(len(values(text)), text.count("\n"), "no row twice")
            self.assertLessEqual(set(text.splitlines()), set((ours + theirs).splitlines()))
            was, mine, yours, out = map(values, (base, ours, theirs, text))
            for k in {*was, *mine, *yours}:
                a, b, c = was.get(k), mine.get(k), yours.get(k)
                self.assertEqual(out.get(k), c if b == a else b)
            if ours == base:
                continue                                     # theirs is the answer as it stands, its order too
            common = [n for n in mine if n in out]
            self.assertEqual([n for n in out if n in mine], common, "ours' order stands")
        self.assertGreater(clashes, 400)
        self.assertLess(clashes, 3600)

    def test_an_unchanged_side_has_no_say(self):
        junk = "# not rows at all\n" + A + A
        self.assertEqual(J.merge(junk, junk, junk + "more\n"), (junk + "more\n", []))
        self.assertEqual(J.merge(junk, "mine\n", junk), ("mine\n", []))
        self.assertEqual(J.merge("x", junk, junk), (junk, []))


class WhatItWontRead(unittest.TestCase):
    def test_each_refusal_names_the_file_and_the_line(self):
        deep = '{"id":"q","v":' + "[" * 200000 + "]" * 200000 + "}\n"
        for bad, words in (("nope\n", "Expecting value"), ("[1]\n", "not a JSON object"), ('{"v":1}\n', 'no "id" in this row'),
                           ('{"id":null}\n', "not a word or a number"), ('{"id":[1]}\n', "not a word or a number"), ('{"id":true}\n', "not a word or a number"),
                           ('{"id":"z","id":"y"}\n', "used twice"), (A, "already the key of an earlier row"), ('{"id":"q","v":NaN}\n', "NaN is not JSON"), (deep, "")):
            with self.assertRaises(J.Unreadable, msg=bad[:40]) as caught:
                J.merge(A, A + B, A + bad)
            self.assertIn("theirs, line 2: ", str(caught.exception))
            self.assertIn(words, str(caught.exception))


class TheCommand(unittest.TestCase):
    def setUp(self):
        self.room = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.room)

    def files(self, *texts):
        paths = []
        for name, text in zip(("base", "ours", "theirs"), texts):
            paths.append(os.path.join(self.room, name))
            with open(paths[-1], "wb") as fh:
                fh.write(text if isinstance(text, bytes) else text.encode())
        return paths

    def run_it(self, *args, **more):
        return subprocess.run([sys.executable, GIFT, *args], capture_output=True, timeout=60, **more)

    def read(self, name):
        with open(os.path.join(self.room, name), "rb") as fh:
            return fh.read().decode()

    def test_it_prints_the_merge_and_touches_nothing(self):
        done = self.run_it(*self.files(A, A + B, A + C))
        self.assertEqual((done.returncode, done.stdout.decode(), done.stderr), (0, A + B + C, b""))
        self.assertEqual(self.read("ours"), A + B)

    def test_write_puts_it_in_ours_and_keeps_the_files_mode(self):
        paths = self.files(A, A + B, A + C)
        os.chmod(paths[1], 0o640)
        done = self.run_it("--write", *paths)
        self.assertEqual((done.returncode, done.stdout), (0, b""))
        self.assertEqual((self.read("ours"), self.read("theirs"), self.read("base")), (A + B + C, A + C, A))
        self.assertEqual(os.stat(paths[1]).st_mode & 0o777, 0o640)
        self.assertEqual(sorted(os.listdir(self.room)), ["base", "ours", "theirs"], "nothing is left beside it")

    def test_a_conflict_exits_1_and_names_the_row(self):
        paths = self.files(A, row("a", 2), row("a", 3))
        done = self.run_it(*paths)
        self.assertEqual(done.returncode, 1)
        self.assertIn(b'id "a": changed two ways', done.stderr)
        self.assertEqual(done.stdout.count(b"<<<<<<< ours\n"), 1)
        self.assertEqual(self.run_it("--write", *paths).returncode, 1)
        self.assertEqual(self.read("ours").encode(), done.stdout)

    def test_a_file_it_cant_read_prints_nothing_and_exits_2(self):
        paths = self.files(A, A + B, A + "oops\n")
        done = self.run_it(*paths)
        self.assertEqual((done.returncode, done.stdout), (2, b""))
        self.assertIn((paths[2] + ", line 2: ").encode(), done.stderr)

    def test_and_with_write_both_whole_files_stand_between_marks(self):
        self.assertEqual(self.run_it("--write", *self.files(A, A + B, A + "oops")).returncode, 2)
        self.assertEqual(self.read("ours"), "<<<<<<< ours\n" + A + B + "=======\n" + A + "oops\n>>>>>>> theirs\n")
        self.assertEqual(self.run_it("--write", *self.files(A, b"\xff\n", A + B)).returncode, 2)
        with open(os.path.join(self.room, "ours"), "rb") as fh:
            self.assertEqual(fh.read(), b"<<<<<<< ours\n\xff\n=======\n" + (A + B).encode() + b">>>>>>> theirs\n")

    def test_bad_usage(self):
        paths = self.files(A, A, A)
        for args in ((), paths[:2], paths + paths[:1], ["--nope", *paths], ["--key"], [paths[0], paths[1], self.room + "/none"], [paths[0], paths[1], self.room]):
            done = self.run_it(*args)
            self.assertEqual(done.returncode, 2, args)
            self.assertNotIn(b"Traceback", done.stderr)
        self.assertEqual(self.run_it("--key", "seq", *self.files("", '{"seq":1}', '{"seq":2}')).stdout, b'{"seq":1}\n{"seq":2}\n')

    def test_help_carries_the_edge_and_the_selftest_is_green(self):
        said = self.run_it("--help").stdout.decode()
        self.assertIn("it does not know whether the two of them together still make", said)
        self.assertEqual(self.run_it("--selftest").returncode, 0)

    @unittest.skipUnless(shutil.which("git"), "no git here")
    def test_git_uses_it_as_a_merge_driver(self):
        def git(*args):
            return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", *args],
                                  cwd=self.room, capture_output=True, text=True)

        def write(text, name="log.jsonl"):
            with open(os.path.join(self.room, name), "w") as fh:
                fh.write(text)
            git("add", "-A")
            git("commit", "-qm", "x")
        git("init", "-qb", "main")
        git("config", "merge.jsonl.driver", '"%s" "%s" --write %%O %%A %%B' % (sys.executable, GIFT))
        write("*.jsonl merge=jsonl\n", ".gitattributes")
        write(A)
        git("checkout", "-qb", "side")
        write(A + C)
        git("checkout", "-q", "main")
        write(A + B)
        plain = git("-c", "merge.jsonl.driver=git merge-file %A %O %B", "merge", "side")
        self.assertNotEqual(plain.returncode, 0, "git alone calls this a conflict, which is why the Gift is here")
        git("merge", "--abort")
        self.assertEqual(git("merge", "side").returncode, 0)
        self.assertEqual(self.read("log.jsonl"), A + B + C)
        git("checkout", "-qb", "two", "HEAD~1")
        write(row("a", 2) + B)
        git("checkout", "-qb", "three", "HEAD~1")
        write(row("a", 3) + B)
        self.assertNotEqual(git("merge", "two").returncode, 0)
        self.assertIn("UU log.jsonl", git("status", "--porcelain").stdout)
        self.assertIn("<<<<<<< ours", self.read("log.jsonl"))


if __name__ == "__main__":
    unittest.main(verbosity=1)
