#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""The tests of stands-on, each named for what it says. Run: python3 test_stands-on.py"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "stands-on.py")
_s = importlib.util.spec_from_file_location("stands_on", TOOL)
S = importlib.util.module_from_spec(_s)
_s.loader.exec_module(S)


def ask(rows, *words, raw=None):
    given = raw if raw is not None else "".join(json.dumps(r) + "\n" for r in rows).encode()
    r = subprocess.run([sys.executable, TOOL, *words], input=given, capture_output=True, timeout=60)
    return r.returncode, [json.loads(x) for x in r.stdout.decode().splitlines()], r.stderr.decode()


class StandsOn(unittest.TestCase):
    def test_a_stack_down_to_the_floor_stands(self):
        self.assertEqual(ask([{"id": "roof", "on": ["wall"]}, {"id": "wall", "on": ["slab"]}, {"id": "slab", "ground": True}])[:2], (0, []))

    def test_the_floor_can_be_named_on_the_command_line_and_not_listed(self):
        self.assertEqual(ask([{"id": "wall", "on": ["the floor"]}], "--ground", "the floor")[:2], (0, []))

    def test_a_listed_thing_named_as_the_floor_needs_nothing_under_it(self):
        self.assertEqual(ask([{"id": "rock", "on": ["gone"]}, {"id": "wall", "on": ["rock"]}], "--ground", "rock")[:2], (0, []))

    def test_a_thing_on_nothing_hangs(self):
        self.assertEqual(ask([{"id": "kite"}])[:2], (1, [{"id": "kite", "why": "nothing", "by": []}]))

    def test_needing_any_of_nothing_is_still_nothing(self):
        self.assertEqual(ask([{"id": "kite", "on": [], "need": "any"}])[:2], (1, [{"id": "kite", "why": "nothing", "by": []}]))

    def test_a_support_that_isnt_in_the_list_is_named(self):
        self.assertEqual(ask([{"id": "a", "on": ["b", "c"]}, {"id": "b", "ground": True}])[1], [{"id": "a", "why": "missing", "by": ["c"]}])

    def test_all_of_them_are_needed_unless_it_says_any(self):
        rows = [{"id": "shelf", "on": ["good", "bad"]}, {"id": "good", "ground": True}, {"id": "bad"}]
        self.assertEqual(ask(rows)[1], [{"id": "shelf", "why": "under", "by": ["bad"]}, {"id": "bad", "why": "nothing", "by": []}])
        rows[0]["need"] = "any"
        self.assertEqual([r["id"] for r in ask(rows)[1]], ["bad"])

    def test_two_things_leaning_on_each_other_are_a_ring(self):
        self.assertEqual(ask([{"id": "a", "on": ["b"]}, {"id": "b", "on": ["a"]}])[1], [{"id": "a", "why": "ring", "by": ["b"]}, {"id": "b", "why": "ring", "by": ["a"]}])

    def test_a_thing_on_itself_is_a_ring_of_one(self):
        self.assertEqual(ask([{"id": "a", "on": ["a"]}])[1], [{"id": "a", "why": "ring", "by": []}])

    def test_a_ring_with_one_foot_on_the_floor_still_hangs_when_all_are_needed(self):
        rows = [{"id": "a", "on": ["b", "floor"]}, {"id": "b", "on": ["a"]}]
        self.assertEqual([r["why"] for r in ask(rows, "--ground", "floor")[1]], ["ring", "ring"])

    def test_a_ring_stands_when_one_of_them_has_another_way_down(self):
        rows = [{"id": "a", "on": ["b", "floor"], "need": "any"}, {"id": "b", "on": ["a"]}]
        self.assertEqual(ask(rows, "--ground", "floor")[:2], (0, []))

    def test_what_sits_on_a_ring_isnt_in_it(self):
        rows = [{"id": "hat", "on": ["a"]}, {"id": "a", "on": ["b"]}, {"id": "b", "on": ["a"]}]
        self.assertEqual(ask(rows)[1][0], {"id": "hat", "why": "under", "by": ["a"]})

    def test_two_rings_are_told_apart(self):
        rows = [{"id": "a", "on": ["b"]}, {"id": "b", "on": ["a", "c"]}, {"id": "c", "on": ["d"]}, {"id": "d", "on": ["c"]}]
        self.assertEqual([r["by"] for r in ask(rows)[1]], [["b"], ["a"], ["d"], ["c"]])

    def test_the_answer_comes_in_the_order_given_and_the_same_every_time(self):
        rows = [{"id": x} for x in "zyxabc"]
        self.assertEqual([r["id"] for r in ask(rows)[1]], list("zyxabc"))
        self.assertEqual(ask(rows), ask(rows))

    def test_a_support_said_twice_counts_once(self):
        self.assertEqual(ask([{"id": "a", "on": ["f", "f"]}], "--ground", "f")[:2], (0, []))
        self.assertEqual(ask([{"id": "a", "on": ["g", "g"]}])[1], [{"id": "a", "why": "missing", "by": ["g"]}])

    def test_a_long_stack_and_a_long_ring_are_no_trouble(self):
        n = 30000
        stack = [{"id": str(i), "on": [str(i + 1)]} for i in range(n)]
        self.assertEqual(ask(stack, "--ground", str(n))[:2], (0, []))
        got = S.rings({r["id"]: r["on"] for r in stack + [{"id": str(n), "on": ["0"]}]})
        self.assertEqual((len(got), len(set(got.values()))), (n + 1, 1))

    def test_an_empty_list_stands(self):
        self.assertEqual(ask([])[:2], (0, []))

    def test_other_keys_and_other_alphabets_are_left_alone(self):
        self.assertEqual(ask([{"id": "Zdeň", "note": 1, "on": ["氷"]}])[1], [{"id": "Zdeň", "why": "missing", "by": ["氷"]}])

    def test_a_list_it_cant_read_is_refused_and_the_line_is_named(self):
        for bad, says in ((b'{"id":"a"}\nnope\n', "line 2 isn't JSON"), (b'{"on":[]}\n', "line 1 has no id"), (b'{"id":"a","on":"b"}\n', "on is a list"),
                          (b'{"id":"a","need":"some"}\n', "need is all or any"), (b'{"id":"a"}\n{"id":"a"}\n', "line 2: a is in the list twice"),
                          (b'{"id":"a","ground":"yes"}\n', "ground is true or false"), (b"\xff\n", "isn't UTF-8")):
            code, out, err = ask(None, raw=bad)
            self.assertEqual((code, out), (2, []), bad)
            self.assertIn(says, err)

    def test_a_word_it_doesnt_know_is_refused(self):
        self.assertEqual(ask([], "--flor", "x")[0], 2)
        self.assertEqual(ask([], "--ground")[0], 2)
        self.assertEqual(ask([], "one", "two")[0], 2)

    def test_it_reads_a_file_and_says_so_when_there_isnt_one(self):
        with tempfile.TemporaryDirectory() as td:
            f = os.path.join(td, "list.jsonl")
            with open(f, "w") as fh:
                fh.write('{"id":"kite"}\n')
            self.assertEqual(ask([], f)[0], 1)
            self.assertEqual(ask([], os.path.join(td, "no"))[0], 2)

    def test_help_and_the_selftest(self):
        r = subprocess.run([sys.executable, TOOL, "--help"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertIn("THE EDGE", r.stdout)
        self.assertEqual(subprocess.run([sys.executable, TOOL, "--selftest"], capture_output=True).returncode, 0)


if __name__ == "__main__":
    unittest.main()
