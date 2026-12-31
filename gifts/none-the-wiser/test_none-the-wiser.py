#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""python3 test_none-the-wiser.py: exit 0 all hold, 1 one doesn't"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "none-the-wiser.py")
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("none_the_wiser", TOOL)
N = importlib.util.module_from_spec(spec)
spec.loader.exec_module(N)

# A colony of ants. A raid comes every so often, and the box has to remember when the next one's due
ANTS = """
import json, os, sys
to, was, kept, keeps = int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4].split(",")
s = {"tick": 0, "ants": 50, "raid": 7}
if os.path.exists(was): s.update(json.load(open(was)))
while s["tick"] < to:
    s["tick"] += 1; s["ants"] += 3; s["raid"] -= 1
    if s["raid"] == 0: s["ants"] //= 2; s["raid"] = 7; print("raid at", s["tick"])
json.dump({k: s[k] for k in keeps}, open(kept, "w"))
"""


def leg_of(step, start, keeps):
    """a made-up program, in this process"""
    def leg(at, to, kept):
        s = dict(start, **(json.loads(kept) if kept else {}))
        for i in range(at, to):
            step(s, i)
        return json.dumps({k: s[k] for k in keeps}).encode(), b""
    return leg


class Saves(unittest.TestCase):
    def test_a_save_that_holds_everything_is_none_the_wiser(self):
        got = N.none_the_wiser(leg_of(lambda s, i: s.update(a=s["a"] + s["b"], b=s["b"] + 1), {"a": 0, "b": 1}, ["a", "b"]), 20)
        self.assertEqual([r["stop"] for r in got["stops"]], [1, 5, 10, 15, 19])
        self.assertTrue(all(r["apart"] == [] for r in got["stops"]))

    def test_what_was_left_out_shows_in_what_it_touches(self):
        got = N.none_the_wiser(leg_of(lambda s, i: s.update(a=s["a"] + s["b"], b=s["b"] + 1), {"a": 0, "b": 1}, ["a"]), 20, [1, 10])
        self.assertEqual([r["apart"] for r in got["stops"]], [["a"], ["a"]])

    def test_a_program_that_is_not_the_same_twice_is_not_blamed_on_its_save(self):
        rolls = iter(range(1000))
        got = N.none_the_wiser(leg_of(lambda s, i: s.update(a=next(rolls)), {"a": 0}, ["a"]), 4)
        self.assertEqual((got["cant_tell"], got["stops"]), ("two whole runs don't agree: a", []))

    def test_a_save_that_never_changes_proves_nothing(self):
        got = N.none_the_wiser(leg_of(lambda s, i: s.update(a=s["a"] + 1), {"a": 0, "name": "x"}, ["name"]), 4)
        self.assertIn("anything would match", got["cant_tell"])

    def test_the_size_of_the_next_step_is_part_of_it(self):
        # it takes bigger and bigger steps, and a new one starts small again
        grow = lambda s, i: s.update(x=s["x"] + s["size"], size=s["size"] * 1.5)
        self.assertEqual(N.none_the_wiser(leg_of(grow, {"x": 0.0, "size": 0.1}, ["x"]), 9, [4])["stops"][0]["apart"], ["x"])
        self.assertEqual(N.none_the_wiser(leg_of(grow, {"x": 0.0, "size": 0.1}, ["x", "size"]), 9, [4])["stops"][0]["apart"], [])

    def test_a_stop_has_to_be_inside(self):
        leg = leg_of(lambda s, i: s.update(a=i), {"a": 0}, ["a"])
        for steps, stops in ((1, None), (5, [0]), (5, [5])):
            with self.assertRaises(N.Unusable):
                N.none_the_wiser(leg, steps, stops)


class Differences(unittest.TestCase):
    def test_they_are_named(self):
        self.assertEqual(N.apart(b'{"a": {"b": [1, 2]}, "c": 1}', b'{"c": 1, "a": {"b": [1, 3]}}'), ["a.b.1"])
        self.assertEqual(N.apart(b'{"a": 1}', b'{"b": 1}'), ["a", "b"])
        self.assertEqual(N.apart(b"[1]", b"[1, 2]"), ["all of it"])

    def test_order_is_not_a_difference_and_a_kind_is(self):
        self.assertEqual(N.apart(b'{"a": 1, "b": 2}', b'{"b": 2, "a": 1}'), [])
        self.assertEqual(N.apart(b'{"on": 1}', b'{"on": true}'), ["on"])

    def test_some_parts_need_not_match(self):
        self.assertEqual(N.apart(b'{"at": {"h": 1}, "atlas": 1}', b'{"at": {"h": 2}, "atlas": 2}', ["at"]), ["atlas"])

    def test_what_is_not_json_goes_by_its_bytes(self):
        self.assertEqual(N.apart(b"\x00abc", b"\x00abd"), ["byte 3"])
        self.assertEqual(N.apart(b"abc", b"abcd"), ["byte 3"])


class Command(unittest.TestCase):
    def go(self, keeps, *more, script=ANTS, tail=("{to}", "{was}", "{kept}")):
        with tempfile.TemporaryDirectory() as room:
            with open(os.path.join(room, "ants.py"), "w") as out:
                out.write(script)
            r = subprocess.run([sys.executable, "-B", TOOL, "--steps", "20", *more, "--", sys.executable, "ants.py", *tail, keeps], cwd=room, capture_output=True, text=True)
            return r.returncode, r.stdout, r.stderr, sorted(os.listdir(room))

    def test_the_box_that_forgot_the_next_raid(self):
        code, said, _, left = self.go("tick,ants", "--stop", "3", "--stop", "14")
        self.assertEqual(code, 3)
        self.assertEqual(said.splitlines(), ["  stopped at 3 · APART. its save is different: ants", "  stopped at 14 · none the wiser"])
        self.assertEqual(left, ["ants.py"])

    def test_and_the_box_that_did_not(self):
        code, said, _, _ = self.go("tick,ants,raid", "--out", "--json")
        self.assertEqual((code, json.loads(said)["stops"][0]), (0, {"stop": 1, "apart": [], "said": True}))

    def test_what_it_prints_can_count_too(self):
        # only the tick is kept, and the tick always comes out right. The raids don't
        self.assertEqual(self.go("tick", "--stop", "3")[0], 0)
        code, said, _, _ = self.go("tick", "--stop", "3", "--out")
        self.assertEqual((code, said.strip()), (3, "stopped at 3 · APART. it said something different"))

    def test_a_program_that_fails_is_not_judged(self):
        code, said, why, _ = self.go("tick", script="import sys; open(sys.argv[3], 'w').write('1'); sys.exit('no such ant')")
        self.assertEqual((code, said), (2, ""))
        self.assertIn("no such ant", why)
        self.assertIn("didn't leave a save", self.go("tick", script="pass")[2])

    def test_it_says_when_it_cannot_tell(self):
        code, said, _, _ = self.go("tick", script="import os, sys; open(sys.argv[3], 'wb').write(os.urandom(9))")
        self.assertEqual((code, said.startswith("can't tell: two whole runs don't agree")), (4, True))

    def test_the_command_has_to_say_where_the_save_goes(self):
        self.assertIn("{was} and {kept}", self.go("tick", tail=("{to}",))[2])


if __name__ == "__main__":
    unittest.main()
