# SPDX-License-Identifier: MIT
"""test_flow-route.py — the external battery for the flow-route gift. Each test's name is the behaviour it holds.

    python3 -m unittest test_flow-route      (from this folder; FLOW_ROUTE_UNDER_TEST points it at a mutant copy)

The differential tests load the water oracle from its design home beside this one; it is the truth this router is
checked against (The Plat, plan §3.16), never a library the router uses.
"""
import importlib.util
import json
import os
import random
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


R = _load("flow_route", os.environ.get("FLOW_ROUTE_UNDER_TEST") or os.path.join(HERE, "flow-route.py"))
ORACLE_PATH = os.path.join(HERE, "..", "water-oracle", "water-oracle.py")
O = _load("water_oracle", ORACLE_PATH) if os.path.exists(ORACLE_PATH) else None


def _stream():
    h = [[9] * 20 for _ in range(5)]
    for k in range(1, 19):
        h[2][k] = 4 - (k - 1) // 6
    h[2][19] = 0
    w = [[0] * 20 for _ in range(5)]
    w[2][1] = 10
    return h, w


def _dam():
    h, w = _stream()
    h[2][10] = 6
    return h, w


def _ponds():
    h = [[9] * 11 for _ in range(5)]
    for k in (1, 2):
        h[1][k] = h[2][k] = h[3][k] = 4
    h[2][3] = 6
    for k in range(4, 7):
        h[2][k] = 10 - k
    for k in (7, 8, 9):
        h[1][k] = h[2][k] = h[3][k] = 0
    w = [[0] * 11 for _ in range(5)]
    w[2][1] = 30
    return h, w


def _rock(rows):
    h = [[9] * 10 for _ in range(rows)]
    for r in range(1, rows - 1):
        for k in range(1, 10):
            h[r][k] = 5 - k // 2
    mid = rows // 2
    h[mid][5] = 7
    w = [[0] * 10 for _ in range(rows)]
    w[mid][1] = 8
    return h, w


def _fork():
    h = [[9] * 9 for _ in range(7)]
    for k in range(1, 4):
        h[3][k] = 7 - k
    h[3][4] = 3
    for r, k, z in ((2, 4, 2), (1, 4, 2), (1, 5, 1), (1, 6, 1), (1, 7, 0), (4, 4, 2), (5, 4, 2), (5, 5, 1), (5, 6, 1),
                    (5, 7, 0)):
        h[r][k] = z
    h[1][8] = h[5][8] = 0
    w = [[0] * 9 for _ in range(7)]
    w[3][1] = 12
    return h, w


def _flat():
    h = [[0, 2, 0, 0, 2, 3, 1, 3], [3, 0, 2, 1, 0, 0, 1, 1], [2, 1, 1, 1, 1, 0, 0, 3], [2, 0, 3, 3, 3, 2, 2, 1],
         [2, 0, 0, 0, 0, 1, 1, 1], [3, 1, 0, 2, 3, 2, 3, 2]]
    w = [[0, 0, 0, 0, 0, 0, 0, 4], [0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 4, 0], [2, 5, 0, 0, 1, 0, 2, 0],
         [0, 0, 0, 1, 0, 0, 0, 4], [0, 0, 2, 0, 4, 0, 0, 0]]
    return h, w


CASES = {"gentle-stream": _stream, "dam-across-stream": _dam, "pond-channel-pond": _ponds,
         "rock-narrow-channel": lambda: _rock(3), "rock-wide-channel": lambda: _rock(5), "equal-fork": _fork,
         "flat-two-exits": _flat}
CORPUS = os.path.join(HERE, "plumb", "corpus")


def case(name):
    """The battery carries its own cases, so it runs in the served home too; the Plumb's corpus holds the same grids
    (checked by HandCases.test_the_plumb_corpus_holds_the_battery_s_own_cases wherever the corpus is present)."""
    return CASES[name]()


def ring(n, inside):
    h = [[9] * n for _ in range(n)]
    for (r, c), v in inside.items():
        h[r][c] = v
    return h


def wet(n, at):
    w = [[0] * n for _ in range(n)]
    for (r, c), v in at.items():
        w[r][c] = v
    return w


def summary(res):
    return res["out"], [(x["stock"], x["level"], x["at_rim"]) for x in res["lakes"]]


def projection(res):
    return json.dumps({k: res[k] for k in ("water_in", "out", "lakes", "depth")}, sort_keys=True,
                      separators=(",", ":"))


def grid(rng):
    rows, cols, hi = rng.randint(3, 9), rng.randint(3, 9), rng.choice([3, 6, 10])
    return ([[rng.randint(0, hi) for _ in range(cols)] for _ in range(rows)],
            [[rng.choice([0, 0, rng.randint(0, 5)]) for _ in range(cols)] for _ in range(rows)])


class HandCases(unittest.TestCase):
    def test_below_the_lip_a_hollow_holds_everything(self):
        self.assertEqual(summary(R.settle(ring(3, {(1, 1): 0}), wet(3, {(1, 1): 8}))), (0, [(8, "8", False)]))

    def test_at_the_spill_exactly_the_excess_leaves(self):
        self.assertEqual(summary(R.settle(ring(3, {(1, 1): 0}), wet(3, {(1, 1): 10}))), (1, [(9, "9", True)]))

    def test_a_lowered_lip_holds_less_and_spills_the_difference(self):
        h = ring(3, {(1, 1): 0})
        h[0][1] = 6
        self.assertEqual(summary(R.settle(h, wet(3, {(1, 1): 8}))), (2, [(6, "6", True)]))

    def test_two_hollows_meeting_at_a_sill_become_one_lake(self):
        h = [[9] * 5, [9, 0, 5, 0, 9], [9] * 5]
        self.assertEqual(summary(R.settle(h, [[0] * 5, [0, 20, 0, 0, 0], [0] * 5])), (0, [(20, "25/3", False)]))

    def test_a_full_pond_passes_its_excess_on_to_the_next(self):
        h, w = case("pond-channel-pond")
        res = R.settle(h, w)
        self.assertEqual([(x["stock"], x["level"]) for x in res["lakes"]], [(12, "6"), (18, "2")])

    def test_a_gentle_stream_rests_nowhere_and_passes_the_whole_way(self):
        h, w = case("gentle-stream")
        res = R.settle(h, w)
        self.assertEqual((res["out"], res["lakes"]), (10, []))
        self.assertEqual(res["passing"][2][1:], [10] * 19)

    def test_the_stream_between_two_ponds_is_the_water_that_passed_the_channel(self):
        h, w = case("pond-channel-pond")
        self.assertEqual(R.settle(h, w)["passing"][2], [0, 0, 0, 18, 18, 18, 18, 0, 0, 0, 0])

    def test_a_wet_cell_carries_no_passing_water(self):
        h, w = case("pond-channel-pond")
        res = R.settle(h, w)
        for r, row in enumerate(res["depth"]):
            for c, d in enumerate(row):
                if d != "0":
                    self.assertEqual(res["passing"][r][c], 0)

    def test_a_dam_across_a_stream_makes_a_pond_behind_it(self):
        h, w = case("dam-across-stream")
        self.assertEqual(summary(R.settle(h, w)), (0, [(10, "43/9", False)]))

    def test_a_rock_dams_a_narrow_channel_and_is_bypassed_in_a_wide_one(self):
        self.assertEqual(R.settle(*case("rock-narrow-channel"))["out"], 0)
        self.assertEqual(R.settle(*case("rock-wide-channel"))["out"], 8)

    def test_cells_touching_only_at_a_corner_do_not_carry_water(self):
        h = [[9] * 5 for _ in range(5)]
        h[1][1], h[2][2], h[3][3] = 3, 2, 1                # a diagonal "ditch"
        self.assertEqual(summary(R.settle(h, wet(5, {(1, 1): 4}))), (0, [(4, "7", False)]))   # it stays in its pit

    def test_at_an_equal_fork_the_stream_divides_evenly(self):
        h, w = case("equal-fork")
        p = R.settle(h, w)["passing"]
        self.assertEqual((p[2][4], p[4][4]), (6, 6))       # the tie rule (Plumb v2 of flow-route; oracle Plumb v3)

    def test_a_level_flat_of_touching_pits_is_one_lake_with_one_pointer_over_its_exits(self):
        h, w = case("flat-two-exits")
        self.assertEqual([(x["stock"], x["level"]) for x in R.settle(h, w)["lakes"]], [(4, "1")])

    def test_a_ring_with_a_way_out_is_not_merged_and_its_excess_drains_on(self):
        # the water oracle's shrunk witness (S06.2347): lake A spills over two equal rim cells, into C (whose only
        # spill returns to A) and down into D; nothing is trapped, so A and C stay full at 4 and D takes the rest
        T = 10
        h = [[T] * 8, [T, T, T, T, 3, 4, 2, T], [T, T, T, 0, 2, T, T, T], [T, T, T, T, 3, T, T, T],
             [T, T, 1, 0, 4, T, T, T], [T, T, 0, T, T, T, T, T], [T] * 8, [T] * 8]
        self.assertEqual(summary(R.settle(h, wet(8, {(1, 4): 6, (2, 3): 7}))),
                         (0, [(8, "4", True), (2, "4", True), (3, "4/3", False)]))

    def test_two_hollows_spilling_into_each_other_with_a_way_out_stay_two_and_the_sill_carries_the_stream(self):
        # S06.2347, shrunk from a 30,000-grid search for the wrongful merge: B (3,4) spills over two equal rim cells —
        # the sill (1,4) into A (1,3), whose only spill returns to B, and (2,5) off the edge. A and B are a ring with a
        # way out: no merge, both full at 2, and the sill carries the water that went round
        T = 99
        h = [[T] * 7, [T, T, T, 1, 2, T, T], [T, T, T, T, 1, 2, 0], [T, T, T, T, 0, T, T]] + [[T] * 7] * 3
        w = [[0] * 7 for _ in range(7)]
        w[3][5] = 6
        res = R.settle(h, w, trace=True)
        self.assertEqual((summary(res), res["merges"], res["passing"][1][4]), ((2, [(1, "2", True), (3, "2", True)]), [], 3))

    def test_a_lake_risen_to_a_flat_spills_into_it(self):
        # the water oracle's shrunk witness (seed 1233): the flat deals off the edge and down into P; P's excess
        # crosses back over the flat, whose pointer sends it off the edge too
        T = 99
        h = [[T] * 7, [1, 4, 4, 4, T, T, T], [T, T, T, 2, T, T, T], [T, T, T, 3, 4, T, T],
             [T, T, T, T, 0, T, T]] + [[T] * 7] * 3
        w = [[0] * 7 for _ in range(8)]
        w[1][2], w[1][4] = 4, 2
        self.assertEqual(summary(R.settle(h, w)), (3, [(3, "4", True)]))

    def test_a_total_through_a_tie_divides_as_its_parts_would(self):
        # dealing n at once equals dealing its parts in turn — why the router may deal totals
        rot_a, rot_b = {}, {}
        whole = dict(R.deal(rot_a, "t", ["a", "b", "c"], 11))
        parts = {}
        for v in (1, 4, 2, 4):
            for o, n in R.deal(rot_b, "t", ["a", "b", "c"], v):
                parts[o] = parts.get(o, 0) + n
        self.assertEqual((whole, rot_a), (parts, rot_b))

    @unittest.skipUnless(os.path.isdir(CORPUS), "the Plumb's corpus lives in the design home")
    def test_the_plumb_corpus_holds_the_battery_s_own_cases(self):
        for name, build in CASES.items():
            with open(os.path.join(CORPUS, name + ".json"), encoding="utf-8") as fh:
                c = json.load(fh)
            self.assertEqual((c["heights"], c["water"]), build(), name)

    def test_rain_on_the_edge_leaves(self):
        self.assertEqual(R.settle([[1, 1], [1, 1]], [[2, 0], [0, 3]])["out"], 5)

    def test_the_trace_speaks_only_the_chart_s_flow_words_and_balances(self):
        res = R.settle(*case("pond-channel-pond"), trace=True)
        self.assertTrue({p["flow"] for p in res["trace"]} <= {"route", "pond-fill", "spill", "runoff-out"})
        self.assertEqual(res["ticks"], len(res["trace"]))

    def test_a_malformed_case_is_refused(self):
        for h, w in (([], []), ([[1, 2], [3]], [[0, 0], [0]]), ([[1]], [[-1]]), ([[True]], [[0]]),
                     ([[1, 1]], [[0, 0], [0, 0]])):
            with self.assertRaises(R.CaseError):
                R.settle(h, w)

    def test_the_printed_edge_ships_in_the_header_and_the_readme(self):
        with open(os.path.join(HERE, "flow-route.py"), encoding="utf-8") as fh:
            src = fh.read()
        with open(os.path.join(HERE, "README.md"), encoding="utf-8") as fh:
            readme = fh.read()
        self.assertIn(R.PRINTED_EDGE, " ".join(src.split()))
        self.assertIn(R.PRINTED_EDGE, " ".join(readme.split()))


class Properties(unittest.TestCase):
    N = 400

    def test_water_is_never_made_or_lost(self):
        rng = random.Random(1)
        for _ in range(self.N):
            h, w = grid(rng)
            res = R.settle(h, w)
            self.assertEqual(res["water_in"], res["out"] + sum(x["stock"] for x in res["lakes"]))

    def test_the_answer_the_passing_water_and_the_trace_do_not_depend_on_the_order_water_is_routed(self):
        rng = random.Random(2)
        for _ in range(self.N):
            h, w = grid(rng)
            a = R.settle(h, w, trace=True)
            cells = [(r, c) for r in range(len(h)) for c in range(len(h[0]))]
            rng.shuffle(cells)
            self.assertEqual(R.canonical(R.settle(h, w, trace=True, order=cells)), R.canonical(a))

    def test_every_lake_is_off_the_edge_and_wet(self):
        rng = random.Random(3)
        for _ in range(self.N):
            h, w = grid(rng)
            res = R.settle(h, w)
            for x in res["lakes"]:
                for r, c in x["cells"]:
                    self.assertFalse(r in (0, len(h) - 1) or c in (0, len(h[0]) - 1))
                    self.assertNotEqual(res["depth"][r][c], "0")

    def test_the_trace_balances_against_the_answer(self):
        rng = random.Random(4)
        for _ in range(self.N):
            h, w = grid(rng)
            res = R.settle(h, w, trace=True)
            amt = {}
            for p in res["trace"]:
                amt[p["flow"]] = amt.get(p["flow"], 0) + p["amount"]
            self.assertEqual(amt.get("pond-fill", 0) - amt.get("spill", 0), sum(x["stock"] for x in res["lakes"]))
            self.assertEqual(amt.get("runoff-out", 0), res["out"])

    def test_the_same_case_gives_the_same_bytes(self):
        rng = random.Random(5)
        for _ in range(50):
            h, w = grid(rng)
            self.assertEqual(R.canonical(R.settle(h, w, trace=True)), R.canonical(R.settle(h, w, trace=True)))


@unittest.skipIf(O is None, "the water oracle's design home is not beside this one")
class Differential(unittest.TestCase):
    GOLDEN = os.path.join(HERE, "..", "water-oracle", "plumb", "golden-v2.json")

    @unittest.skipUnless(os.path.exists(GOLDEN), "the oracle's blessed Plumb lives in its design home")
    def test_the_settled_water_equals_the_oracle_s_on_its_blessed_corpus(self):
        with open(os.path.join(HERE, "..", "water-oracle", "plumb", "golden-v2.json"), encoding="utf-8") as fh:
            golden = json.load(fh)
        for name, ans in golden.items():
            with open(os.path.join(HERE, "..", "water-oracle", "plumb", "corpus", name), encoding="utf-8") as fh:
                c = json.load(fh)
            h, w = c["heights"], c["water"]
            self.assertEqual(projection(R.settle(h, w)), projection(ans), name)

    def test_the_settled_water_equals_the_oracle_s_on_seeded_grids(self):
        rng = random.Random(61106)
        for _ in range(600):
            h, w = grid(rng)
            self.assertEqual(projection(R.settle(h, w)), projection(O.settle(h, w)))



CFORK = [[9, 9, 9, 9, 9, 9, 9], [9, 9, 9, -20, 9, 9, 9], [9, 9, 9, 2, 9, 9, 9], [9, 6, 5, 4, 9, 9, 9],
         [9, 9, 9, 2, 9, 9, 9], [9, 9, 9, -20, 9, 9, 9], [9, 9, 9, 9, 9, 9, 9]]
CNODE = "cell 3,3|2,3;4,3"


def _one(r, c, n=1, R=7, C=7):
    w = [[0] * C for _ in range(R)]
    w[r][c] = n
    return w


def _held(h, res, rain, keep=4):
    w = [row[:] for row in rain]
    for L in res["lakes"]:
        cells = [tuple(c) for c in L["cells"]]
        low = min(cells, key=lambda c: (h[c[0]][c[1]], c[0], c[1]))
        w[low[0]][low[1]] += L["stock"] * keep // 4
    return w


class Carry(unittest.TestCase):
    """Plumb v3 (the tie note v1.3): pointers carry between lot-days, off the replay, by the oracle's rule."""

    def test_without_pointers_the_answer_carries_none(self):
        self.assertNotIn("pointers", R.settle(CFORK, _one(3, 1)))

    def test_one_unit_a_day_through_a_fork_alternates_its_ways(self):
        d1 = R.settle(CFORK, _one(3, 1), pointers={})
        d2 = R.settle(CFORK, _one(3, 1), pointers=d1["pointers"])
        self.assertEqual((d1["pointers"], d2["pointers"]), ({CNODE: 1}, {}))
        self.assertNotEqual(d1["lakes"][0]["cells"], d2["lakes"][0]["cells"])

    def test_a_pointer_nothing_touched_passes_through_unchanged(self):
        self.assertEqual(R.settle(CFORK, [[0] * 7 for _ in range(7)], pointers={CNODE: 1})["pointers"], {CNODE: 1})

    def test_a_tie_whose_ways_end_in_one_lake_carries_nothing(self):
        h = [[9, 9, 9, 9, 9], [9, 3, 5, 3, 9], [9, 2, 9, 2, 9], [9, 1, 0, 1, 9], [9, 9, 9, 9, 9]]
        w = [[0] * 5 for _ in range(5)]
        w[1][2] = 3
        self.assertEqual(R.settle(h, w, pointers={})["pointers"], {})
        high = [[9, 9, 9, 9, 9], [9, 7, 8, 7, 9], [9, 6, 9, 6, 9], [9, 5, 0, 5, 9], [9, 9, 1, 9, 9]]   # above a low spill
        self.assertEqual(R.settle(high, w, pointers={})["pointers"], {})

    def test_a_tie_that_decides_nothing_keeps_the_pointer_it_came_in_with(self):
        high = [[9, 9, 9, 9, 9], [9, 7, 8, 7, 9], [9, 6, 9, 6, 9], [9, 5, 0, 5, 9], [9, 9, 1, 9, 9]]
        w = [[0] * 5 for _ in range(5)]
        w[1][2] = 3
        self.assertEqual(R.settle(high, w, pointers={"cell 1,2|1,1;1,3": 1})["pointers"], {"cell 1,2|1,1;1,3": 1})

    def test_a_carried_pointer_that_is_not_one_is_refused(self):
        for bad in ({CNODE: -1}, {CNODE: True}, {CNODE: "1"}):
            with self.assertRaises(R.CaseError):
                R.settle(CFORK, _one(3, 1), pointers=bad)

    def test_splitting_water_across_two_days_never_changes_where_it_rests(self):
        rng = random.Random(5471)
        for _ in range(120):
            Rr, C = rng.randint(3, 7), rng.randint(3, 7)
            h = [[rng.randint(0, 6) for _ in range(C)] for _ in range(Rr)]
            A = [[rng.choice([0, 0, rng.randint(0, 3)]) for _ in range(C)] for _ in range(Rr)]
            B = [[rng.choice([0, 0, rng.randint(0, 3)]) for _ in range(C)] for _ in range(Rr)]
            AB = [[A[i][j] + B[i][j] for j in range(C)] for i in range(Rr)]
            d1 = R.settle(h, A, pointers={})
            d2 = R.settle(h, _held(h, d1, B), pointers=d1["pointers"])
            one = R.settle(h, AB, pointers={})
            self.assertEqual((d2["lakes"], d1["out"] + d2["out"]), (one["lakes"], one["out"]))

    @unittest.skipIf(O is None, "the oracle's home is not beside this one")
    def test_the_carry_agrees_with_the_oracle_on_water_and_pointers_day_after_day(self):
        rng = random.Random(5472)
        for _ in range(80):
            Rr, C = rng.randint(3, 7), rng.randint(3, 7)
            h = [[rng.randint(0, 6) for _ in range(C)] for _ in range(Rr)]
            po = pr = O.settle(h, [[rng.randint(0, 2) for _ in range(C)] for _ in range(Rr)], pointers={})["pointers"]
            res = None
            for d in range(3):
                rain = [[rng.choice([0, 0, 0, rng.randint(0, 3)]) for _ in range(C)] for _ in range(Rr)]
                water = rain if res is None else _held(h, res, rain, keep=rng.randint(0, 3))
                ro, rr = O.settle(h, water, pointers=po), R.settle(h, water, pointers=pr)
                self.assertEqual((rr["out"], rr["lakes"], rr["pointers"]), (ro["out"], ro["lakes"], ro["pointers"]))
                po, pr, res = ro["pointers"], rr["pointers"], ro


def _sea(rng, rows, cols):
    inner = [[r, c] for r in range(1, rows - 1) for c in range(1, cols - 1)]
    rng.shuffle(inner)
    return sorted(inner[:rng.randint(1, max(1, len(inner) // 4))]) if inner else []


class Outlets(unittest.TestCase):
    """Plumb v4: interior cells named as outlets drain exactly as the grid's edge does (water-oracle Plumb v5)."""

    def test_without_outlets_the_answer_is_v3_s(self):
        rng = random.Random(81)
        for _ in range(150):
            h, w = grid(rng)
            base = R.canonical(R.settle(h, w))
            self.assertEqual(R.canonical(R.settle(h, w, outlets=None)), base)
            self.assertEqual(R.canonical(R.settle(h, w, outlets=[])), base)

    def test_water_on_an_outlet_leaves(self):
        h = ring(3, {(1, 1): 0})
        self.assertEqual(summary(R.settle(h, wet(3, {(1, 1): 4}), outlets=[[1, 1]])), (4, []))
        self.assertEqual(summary(R.settle(h, wet(3, {(1, 1): 4}))), (0, [(4, "4", False)]))

    def test_a_river_reaches_the_sea_and_leaves(self):
        h = [[9] * 7, [9] * 7, [9, 5, 4, 3, 2, 0, 9], [9] * 7, [9] * 7]
        w = [[0] * 7 for _ in range(5)]
        w[2][1] = 6
        self.assertEqual(summary(R.settle(h, w, outlets=[[2, 5]])), (6, []))
        self.assertEqual(summary(R.settle(h, w)), (0, [(6, "11/3", False)]))

    def test_a_hollow_whose_lowest_rim_falls_to_an_outlet_spills_into_it(self):
        h = [[9] * 6, [9, 5, 5, 5, 9, 9], [9, 5, 0, 3, 1, 9], [9, 5, 5, 5, 9, 9], [9] * 6]
        w = [[0] * 6 for _ in range(5)]
        w[2][2] = 10
        self.assertEqual(summary(R.settle(h, w, outlets=[[2, 4]])), (7, [(3, "3", True)]))

    def test_water_is_never_made_or_lost_and_no_outlet_is_under_a_lake(self):
        rng = random.Random(82)
        for _ in range(200):
            h, w = grid(rng)
            sea = _sea(rng, len(h), len(h[0]))
            r = R.settle(h, w, outlets=sea)
            self.assertEqual(sum(x["stock"] for x in r["lakes"]) + r["out"], sum(map(sum, w)))
            for lake in r["lakes"]:
                self.assertFalse({tuple(c) for c in lake["cells"]} & {tuple(c) for c in sea})

    @unittest.skipIf(O is None, "the water oracle is not beside this home")
    def test_the_router_agrees_with_the_oracle_on_a_sea(self):
        rng = random.Random(83)
        for _ in range(300):
            h, w = grid(rng)
            sea = _sea(rng, len(h), len(h[0]))
            self.assertEqual(projection(R.settle(h, w, outlets=sea)), projection(O.settle(h, w, outlets=sea)),
                             (h, w, sea))

    def test_the_command_line_reads_outlets(self):
        import subprocess, sys, tempfile
        h = [[9] * 7, [9] * 7, [9, 5, 4, 3, 2, 0, 9], [9] * 7, [9] * 7]
        w = [[0] * 7 for _ in range(5)]
        w[2][1] = 6
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump({"heights": h, "water": w, "outlets": [[2, 5]]}, fh)
        try:
            path = os.environ.get("FLOW_ROUTE_UNDER_TEST") or os.path.join(HERE, "flow-route.py")
            r = subprocess.run([sys.executable, path, "settle", fh.name], capture_output=True, text=True)
        finally:
            os.unlink(fh.name)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(summary(json.loads(r.stdout)), (6, []))

    def test_a_malformed_outlet_is_refused(self):
        h, w = ring(3, {(1, 1): 0}), wet(3, {})
        for bad in ([[3, 0]], [[0, -1]], [[1]], [[1, 1.0]], [[True, 1]], "1,1", [(1, 1)], {"1": 1}):
            with self.assertRaises(R.CaseError, msg=repr(bad)):
                R.settle(h, w, outlets=bad)


class ShelfBesideAnotherLake(unittest.TestCase):
    """Outside Read plat-line-tool/2, finding 7 (S16.1250): a pool's flood crosses a dry shelf to its spill cell, and a
    DIFFERENT lake touches that spill cell. The shelf walk asked whether any wet cell touched the spill cell, so the
    receiving lake switched the walk off and the shelf's passing read 0. Only the emitting pool's own water counts."""

    def test_the_shelf_a_flood_crosses_carries_it_though_another_lake_touches_the_spill_cell(self):
        g = [[9] * 5 for _ in range(5)]
        g[1], g[2] = [9, 9, 9, 1, 2], [9, 0, 5, 5, 9]
        w = [[0] * 5 for _ in range(5)]
        w[2][1] = 30
        res = R.settle(g, w)
        self.assertEqual(res["passing"][2][2], 25)
        self.assertEqual(res["passing"][2][3], 25)
        self.assertEqual(res["out"], 24)



class PassingLeftOut(unittest.TestCase):
    """v4 `passing=False` (S17.1309, owed flow-route-settle-skip-passing): the passing water is most of a big settle's
    time and a check that reads only the lakes, the trace and `out` never needs it. Left out, every other field is the
    same bytes."""

    def test_without_passing_every_other_field_is_the_same_bytes_over_seeded_grids(self):
        rng = random.Random(1709)
        for _ in range(300):
            rows, cols = rng.randint(2, 7), rng.randint(2, 7)
            h = [[rng.randint(0, 9) for _ in range(cols)] for _ in range(rows)]
            w = [[rng.choice((0, 0, 1, 3, 12)) for _ in range(cols)] for _ in range(rows)]
            for kw in ({}, {"trace": True}, {"trace": True, "pointers": {}}):
                full = R.settle(h, w, **kw)
                lean = R.settle(h, w, passing=False, **kw)
                self.assertNotIn("passing", lean)
                full.pop("passing")
                self.assertEqual(R.canonical(lean), R.canonical(full), (h, w, kw))

    def test_by_default_the_answer_still_carries_passing(self):
        self.assertIn("passing", R.settle([[9, 9, 9], [9, 0, 9], [9, 9, 9]], [[0, 0, 0], [0, 7, 0], [0, 0, 0]]))

    def test_passing_is_true_or_false(self):
        for bad in (0, 1, None, "no"):
            with self.assertRaises(R.CaseError, msg=repr(bad)):
                R.settle([[1, 1], [1, 1]], [[0, 0], [0, 0]], passing=bad)


class TicksLeftOut(unittest.TestCase):
    """`ticks=False`: a caller that doesn't read the count of transfers says so. Left out, every other field is the
    same bytes, and with `passing=False` the JavaScript twin takes its plain pour (held to this file by plumb/conform_js.py)."""

    def test_without_ticks_every_other_field_is_the_same_bytes_over_seeded_grids(self):
        rng = random.Random(2027)
        for _ in range(200):
            rows, cols = rng.randint(2, 7), rng.randint(2, 7)
            h = [[rng.randint(0, 9) for _ in range(cols)] for _ in range(rows)]
            w = [[rng.choice((0, 0, 1, 3, 12)) for _ in range(cols)] for _ in range(rows)]
            for kw in ({}, {"trace": True}, {"passing": False, "pointers": {}}):
                full, lean = R.settle(h, w, **kw), R.settle(h, w, ticks=False, **kw)
                self.assertIn("ticks", full)
                self.assertNotIn("ticks", lean)
                full.pop("ticks")
                self.assertEqual(R.canonical(lean), R.canonical(full), (h, w, kw))

    def test_ticks_is_true_or_false(self):
        for bad in (0, 1, None, "no"):
            with self.assertRaises(R.CaseError, msg=repr(bad)):
                R.settle([[1, 1], [1, 1]], [[0, 0], [0, 0]], ticks=bad)


class SpeedPath(unittest.TestCase):
    """S18.0926 (owed dikw-drainage-fast-path): the settle takes its cells high to low, keeps its depressions in id
    order, and remembers a cell's ways, a spill cell's ways out of its depression, and trapped()'s reach between
    merges; the replay keeps its cells low to high. Every answer is the same bytes as before (witnessed old against
    new at region 64). These hold the three things the speed rests on: the replay's order (a dry flat's passing water
    is read off it), a merge forgetting what trapped() remembered, and a spill cell's ways belonging to its own
    depression (one spill cell can serve two)."""

    def test_a_dry_flat_s_passing_water_follows_the_replay_s_order(self):
        # a flat of pits at height 0 (cells 2,3 / 3,2 / 3,3) with no capacity and several spills: its arrivals are
        # dealt over the spills by one pointer, so which cell's water walks to which spill follows the replay's
        # order. Pinned from the Gift as it stood before S18.0926; replayed high to low the flat reads 2, 2, 3.
        h = [[2, 1, 0, 2, 3], [0, 1, 2, 2, 3], [1, 0, 3, 0, 0], [2, 1, 0, 0, 0], [3, 2, 0, 2, 0]]
        w = [[2, 2, 1, 0, 1], [0, 1, 1, 1, 0], [0, 1, 0, 0, 0], [1, 0, 2, 2, 2], [0, 1, 0, 1, 1]]
        res = R.settle(h, w)
        self.assertEqual(res["passing"], [[2, 2, 2, 0, 1], [1, 1, 1, 1, 0], [0, 0, 0, 3, 2], [1, 0, 3, 5, 4],
                                          [0, 1, 1, 1, 1]])
        self.assertEqual(res["out"], 19)

    @unittest.skipUnless(os.path.isdir(CORPUS), "the Plumb's corpus and golden live in the design home")
    def test_merges_and_shared_spill_cells_answer_their_golden_trace_in_time(self):
        # the corpus cases a stale memo or a misordered replay moves: merges (a memo a merge must clear), a spill cell
        # two depressions share (whose ways out differ by depression: shared, the water runs back in for ever), and
        # the cases whose trace the replay's order writes. Driven through the command line under a deadline, so a
        # build that never finishes fails here instead of hanging the battery.
        import subprocess, sys
        path = os.environ.get("FLOW_ROUTE_UNDER_TEST") or os.path.join(HERE, "flow-route.py")
        with open(os.path.join(HERE, "plumb", "golden-v6.json"), encoding="utf-8") as fh:
            golden = json.load(fh)
        for name in ("sill-merge.json", "tie-ring-with-exit.json", "tie-sill-stream.json", "dry-sill-two-lakes.json",
                     "flat-two-exits.json", "bowl-terraces.json", "outlet-tie-sea-or-pit.json"):
            case = os.path.join(HERE, "plumb", "corpus", name)
            try:
                r = subprocess.run([sys.executable, path, "trace", case], capture_output=True, text=True, timeout=30)
            except subprocess.TimeoutExpired:
                self.fail("%s did not settle in 30 s" % name)
            self.assertEqual(r.returncode, 0, "%s: %s" % (name, r.stderr[-300:]))
            self.assertEqual(json.loads(r.stdout), golden[name], name)

    def test_the_settle_order_is_free_and_the_answer_is_the_same(self):
        # the Gift's order= is the battery's handle on the settle's cell order; high to low (the default now) and
        # every cell reversed must give the same bytes, merges included
        rng = random.Random(180926)
        for _ in range(200):
            n = rng.randint(3, 7)
            h = [[rng.randint(0, 4) for _ in range(n)] for _ in range(n)]
            w = [[rng.randint(0, 3) for _ in range(n)] for _ in range(n)]
            cells = [(r, c) for r in range(n) for c in range(n)]
            try:
                a = R.settle(h, w, trace=True)
                b = R.settle(h, w, trace=True, order=cells[::-1])
            except Exception as e:                         # a crash is a failed reading here, never a pass
                self.fail("settle raised %r on %r" % (e, (h, w)))
            self.assertEqual(R.canonical(a), R.canonical(b), (h, w))


def hip_roof(cells, k=1):
    """An exact hip roof over unit cells, sampled k per block: each point's height is its L-infinity distance to the
    nearest outside cell, in grid steps (0 on and off the outline's edge). Every 0 is an eave or the ground."""
    xs, ys = [x for x, _ in cells], [y for _, y in cells]
    x0, y0, x1, y1 = min(xs) - 1, min(ys) - 1, max(xs) + 2, max(ys) + 2
    ext = [(x, y) for x in range(x0, x1) for y in range(y0, y1) if (x, y) not in cells]
    g = []
    for py in range(k * y0, k * y1 + 1):
        row = []
        for px in range(k * x0, k * x1 + 1):
            if not any(k * cx <= px <= k * (cx + 1) and k * cy <= py <= k * (cy + 1) for cx, cy in cells):
                row.append(0)
                continue
            row.append(min(max(max(k * ex - px, 0, px - k * (ex + 1)), max(k * ey - py, 0, py - k * (ey + 1)))
                           for ex, ey in ext))
        g.append(row)
    return g


L_SHAPE = {(x, y) for x in range(6) for y in range(6)} - {(x, y) for x in range(3, 6) for y in range(3, 6)}


def _roof(k):
    h = hip_roof(L_SHAPE, k)
    return h, [[r, c] for r, row in enumerate(h) for c, v in enumerate(row) if v == 0], [[1] * len(h[0]) for _ in h]


def _eight_connected(cells):
    cells = {tuple(c) for c in cells}
    start = min(cells)
    seen, todo = {start}, [start]
    while todo:
        r, c = todo.pop()
        for n in ((r + a, c + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
            if n in cells and n not in seen:
                seen.add(n)
                todo.append(n)
    return seen == cells


class EightNeighbours(unittest.TestCase):
    """Plumb v5 (water-oracle Plumb v6): with neighbours=8 the diagonals are ways, rim cells, catchment and touching
    water. Terrain keeps four; a roof takes eight."""
    N = 300

    def test_without_neighbours_or_with_four_the_answer_is_v4_s(self):
        rng = random.Random(81)
        for _ in range(self.N):
            h, w = grid(rng)
            base = R.canonical(R.settle(h, w, trace=True))
            self.assertEqual(R.canonical(R.settle(h, w, trace=True, neighbours=4)), base)
            self.assertEqual(R.depressions(h, neighbours=4), R.depressions(h))

    def test_on_a_hip_roof_four_neighbours_list_empty_hollows_at_the_valley_and_eight_list_none(self):
        for k in (1, 2, 4):
            h, eaves, _ = _roof(k)
            four = R.depressions(h, outlets=eaves)
            self.assertTrue(four, k)
            self.assertEqual({v[3] for v in four.values()}, {0}, k)      # every one of them holds nothing
            self.assertEqual(R.depressions(h, outlets=eaves, neighbours=8), {}, k)

    def test_a_hip_roof_stands_no_water_with_either_and_eight_posts_no_pond_fill_on_it(self):
        h, eaves, rain = _roof(2)
        flows = {}
        for nb in (4, 8):
            r = R.settle(h, rain, trace=True, outlets=eaves, neighbours=nb)
            self.assertEqual((r["out"], r["lakes"]), (sum(map(sum, rain)), []), nb)
            flows[nb] = {t["flow"] for t in r["trace"]}
        self.assertIn("pond-fill", flows[4])
        self.assertEqual(flows[8], {"route", "runoff-out"})

    def test_with_eight_the_valley_s_water_comes_off_the_roof_at_the_valley_s_foot(self):
        for k in (2, 4):
            h, eaves, rain = _roof(k)
            foot = (4 * k, 4 * k)                              # the reflex corner of the L, on the eave
            p4 = R.settle(h, rain, outlets=eaves)["passing"]
            p8 = R.settle(h, rain, outlets=eaves, neighbours=8)["passing"]
            ground = [(r, c) for r, row in enumerate(h) for c, v in enumerate(row) if v == 0]
            self.assertEqual(max(ground, key=lambda x: (p8[x[0]][x[1]], x)), foot, k)
            self.assertGreater(p8[foot[0]][foot[1]], p4[foot[0]][foot[1]], k)

    def test_a_wall_that_touches_only_at_a_corner_leaks_with_eight_and_holds_with_four(self):
        h = [[1, 1, 9, 9, 9], [1, 2, 9, 9, 9], [9, 9, 0, 9, 9], [9] * 5, [9] * 5]
        w = wet(5, {(2, 2): 5})
        self.assertEqual(summary(R.settle(h, w, neighbours=8)), (3, [(2, "2", True)]))
        self.assertEqual(summary(R.settle(h, w, neighbours=4)), (0, [(5, "5", False)]))

    def test_two_pits_touching_only_at_a_corner_are_one_lake_with_eight(self):
        h = [[5, 5, 5, 5], [5, 0, 5, 5], [5, 5, 0, 5], [5, 5, 5, 5]]
        w = wet(4, {(1, 1): 3})
        self.assertEqual(summary(R.settle(h, w, neighbours=8)), (0, [(3, "3/2", False)]))
        self.assertEqual(len(R.depressions(h, neighbours=8)), 1)
        self.assertEqual(len(R.depressions(h, neighbours=4)), 2)

    def test_a_peak_whose_only_ways_are_its_diagonals_deals_them_round_robin(self):
        h = [[9] * 5, [9, 1, 6, 1, 9], [9, 6, 5, 6, 9], [9, 1, 6, 1, 9], [9] * 5]
        r = R.settle(h, wet(5, {(2, 2): 7}), neighbours=8)
        self.assertEqual([(x["cells"], x["stock"]) for x in r["lakes"]],
                         [([[1, 1]], 2), ([[1, 3]], 2), ([[3, 1]], 2), ([[3, 3]], 1)])

    def test_with_eight_every_lake_is_eight_connected_and_the_trace_balances(self):
        rng = random.Random(82)
        for _ in range(self.N):
            h, w = grid(rng)
            r = R.settle(h, w, trace=True, neighbours=8)
            self.assertEqual(r["water_in"], r["out"] + sum(x["stock"] for x in r["lakes"]))
            for x in r["lakes"]:
                self.assertTrue(_eight_connected(x["cells"]), (h, w))
            amt = {}
            for t in r["trace"]:
                amt[t["flow"]] = amt.get(t["flow"], 0) + t["amount"]
            self.assertEqual(amt.get("pond-fill", 0) - amt.get("spill", 0), sum(x["stock"] for x in r["lakes"]))
            self.assertEqual(amt.get("runoff-out", 0), r["out"])

    def test_with_eight_the_answer_the_passing_water_and_the_trace_do_not_depend_on_order(self):
        rng = random.Random(83)
        for _ in range(self.N):
            h, w = grid(rng)
            a = R.settle(h, w, trace=True, neighbours=8)
            cells = [(r, c) for r in range(len(h)) for c in range(len(h[0]))]
            rng.shuffle(cells)
            self.assertEqual(R.canonical(R.settle(h, w, trace=True, order=cells, neighbours=8)), R.canonical(a))

    @unittest.skipIf(O is None, "the water oracle's design home is not beside this one")
    def test_with_eight_the_settled_water_equals_the_oracle_s(self):
        rng = random.Random(84)
        for _ in range(self.N):
            h, w = grid(rng)
            self.assertEqual(projection(R.settle(h, w, neighbours=8)), projection(O.settle(h, w, neighbours=8)), (h, w))
        for k in (1, 2, 3):
            h, eaves, rain = _roof(k)
            self.assertEqual(projection(R.settle(h, rain, outlets=eaves, neighbours=8)),
                             projection(O.settle(h, rain, outlets=eaves, neighbours=8)), k)

    def test_the_command_line_reads_neighbours(self):
        import subprocess, sys, tempfile
        h = [[1, 1, 9, 9, 9], [1, 2, 9, 9, 9], [9, 9, 0, 9, 9], [9] * 5, [9] * 5]
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump({"heights": h, "water": wet(5, {(2, 2): 5}), "neighbours": 8}, fh)
        try:
            r = subprocess.run([sys.executable, R.__spec__.origin, "settle", fh.name], capture_output=True, text=True)
        finally:
            os.unlink(fh.name)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(summary(json.loads(r.stdout)), (3, [(2, "2", True)]))

    def test_neighbours_other_than_four_or_eight_are_refused(self):
        h, w = ring(3, {(1, 1): 0}), wet(3, {})
        for bad in (6, 0, 3, True, 8.0, "8", [8], -8):
            with self.assertRaises(R.CaseError, msg=repr(bad)):
                R.settle(h, w, neighbours=bad)
            with self.assertRaises(R.CaseError, msg=repr(bad)):
                R.depressions(h, neighbours=bad)


class Reading(unittest.TestCase):
    """v6/v7: the design-storm reading: which ground drains to the point, what the storm leaves held on it, and the most
    remote route, in commission-predicates' runoff reading."""

    @staticmethod
    def _pit_plane():
        h = [[c for c in range(7)] for _ in range(7)]
        h[3][4] = 2
        return h

    @staticmethod
    def _grass(h):
        return [["grass"] * len(h[0]) for _ in h]

    def test_a_hollow_the_storm_never_fills_and_its_catchment_do_not_contribute(self):
        h = self._pit_plane()
        ro = R.reading(h, 0, self._grass(h))
        self.assertEqual(ro["cells"], {"grass": 43})       # the pit and the five cells whose every route ends in it
        self.assertEqual(ro["stored"], 0)

    def test_a_tie_with_one_branch_to_the_point_contributes(self):
        h = self._pit_plane()
        covers = self._grass(h)
        covers[3][3] = "lawn"                                # its ways: west (to the edge) and east (into the pit)
        self.assertEqual(R.reading(h, 0, covers)["cells"], {"grass": 42, "lawn": 1})

    def test_the_path_is_the_most_remote_route_with_its_length_drop_and_covers(self):
        h = self._pit_plane()
        self.assertEqual(R.reading(h, 0, self._grass(h))["path"],
                         {"m": 6, "drop": 5, "drop_units": 5, "per_m": 1, "covers": ["grass"]})

    def test_a_capacity_zero_flat_passes_everything_and_the_path_crosses_it_to_its_spill(self):
        h = [[5] * 5 for _ in range(5)]
        h[2][0], h[2][1], h[2][2], h[2][3] = 0, 1, 1, 1
        ro = R.reading(h, 0, self._grass(h))
        self.assertEqual(ro["cells"], {"grass": 25})
        self.assertEqual(ro["stored"], 0)
        self.assertEqual(ro["path"], {"m": 5, "drop": 5, "drop_units": 5, "per_m": 1, "covers": ["grass"]})

    def test_a_hollow_the_storm_fills_contributes_and_its_fill_is_stored(self):
        h = [[9, 9, 9, 9, 9], [9, 5, 5, 5, 9], [9, 5, 1, 5, 4], [9, 5, 5, 5, 9], [9, 9, 9, 9, 9]]
        ro = R.reading(h, 1, self._grass(h))                 # 25 units: the hollow holds 4 to its spill at 5
        self.assertEqual(ro["stored"], 4)
        self.assertEqual(ro["cells"], {"grass": 25})

    def test_the_same_hollow_unfilled_holds_its_catchment_off_the_point(self):
        h = [[20] * 5, [20, 15, 15, 15, 20], [20, 15, 0, 15, 4], [20, 15, 15, 15, 20], [20] * 5]
        ro = R.reading(h, 1, self._grass(h))                 # nine units reach a hollow that holds fifteen
        self.assertEqual(ro["stored"], 0)
        self.assertEqual(ro["cells"], {"grass": 16})         # only the edge drains to the point

    # v8: the storm may be a grid, each cell pouring what its own ground sheds (the Plat's rock in the runoff, RW5)
    def test_ground_that_sheds_more_fills_a_hollow_the_even_storm_leaves_unfilled(self):
        h = [[20] * 5, [20, 15, 15, 15, 20], [20, 15, 0, 15, 4], [20, 15, 15, 15, 20], [20] * 5]
        pour = [[1] * 5, [1, 2, 2, 2, 1], [1, 2, 0, 2, 1], [1, 2, 2, 2, 1], [1] * 5]
        ro = R.reading(h, pour, self._grass(h))              # sixteen units reach the hollow that holds fifteen
        self.assertEqual((ro["stored"], ro["cells"]), (15, {"grass": 25}))
        pour[1][1] = 1                                       # fifteen fill it exactly, and exactly full is full
        self.assertEqual(R.reading(h, pour, self._grass(h))["stored"], 15)
        pour[1][2] = 1                                       # fourteen do not
        ro = R.reading(h, pour, self._grass(h))
        self.assertEqual((ro["stored"], ro["cells"]), (0, {"grass": 16}))

    def test_a_grid_of_one_depth_is_that_storm_and_the_callers_grid_is_never_written(self):
        for h, s in ((self._pit_plane(), 3), ([[9, 9, 9, 9, 9], [9, 5, 5, 5, 9], [9, 5, 1, 5, 4], [9, 5, 5, 5, 9], [9] * 5], 1)):
            g = [[s] * len(h[0]) for _ in h]
            self.assertEqual(R.reading(h, g, self._grass(h)), R.reading(h, s, self._grass(h)))
            self.assertEqual(g, [[s] * len(h[0]) for _ in h])

    def test_a_storm_grid_of_another_shape_or_with_a_bad_cell_is_refused(self):
        h = self._pit_plane()
        ok = [[1] * 7 for _ in h]
        for bad in ([], ok[:-1], ok[:-1] + [[1] * 6], ok[:-1] + [1], ok[:-1] + [[1] * 6 + [-1]], ok[:-1] + [[1] * 6 + [True]],
                    ok[:-1] + [[1] * 6 + [1.0]], ok[:-1] + [[1] * 6 + [None]], tuple(map(tuple, ok)), "1", None):
            with self.assertRaises(R.CaseError, msg=repr(bad)):
                R.reading(h, bad, self._grass(h))

    def test_a_perched_pond_that_spills_into_a_closed_hollow_does_not_contribute(self):
        h = [[9, 9, 9, 9, 9, 9],
             [9, 3, 5, 9, 9, 9],
             [9, 9, 4, 0, 0, 9],
             [9, 9, 9, 0, 0, 9],
             [9, 9, 9, 9, 9, 9]]
        ro = R.reading(h, 1, self._grass(h))                 # (1,1) fills to its spill and passes on into a deep hollow
        self.assertEqual(ro["stored"], 0)                    # the full pond is off the contributing area: not counted
        self.assertEqual(ro["cells"], {"grass": 19})         # the eighteen edge cells and (3,1): a capacity-0 flat at
        #                                                      9 among 9s that spills to the edge; nothing else inside

    def test_cells_are_counted_by_cover_and_the_path_lists_every_cover_it_crosses(self):
        h = [[c for c in range(6)] for _ in range(3)]
        covers = [["grass"] * 6 for _ in range(3)]
        covers[1][2] = "roof"
        ro = R.reading(h, 0, covers)
        self.assertEqual(ro["cells"], {"grass": 17, "roof": 1})
        self.assertEqual(ro["path"], {"m": 5, "drop": 4, "drop_units": 4, "per_m": 1, "covers": ["grass", "roof"]})

    def test_side_and_units_per_metre_scale_the_path_and_round_the_drop_down(self):
        h = [[c * 7 for c in range(6)] for _ in range(3)]    # a drop of 28 height units on the longest route
        ro = R.reading(h, 0, self._grass(h), side_m=2, per_m=10)
        self.assertEqual(ro["path"], {"m": 10, "drop": 2, "drop_units": 28, "per_m": 10, "covers": ["grass"]})

    def test_an_outlet_is_a_point_the_ground_drains_to(self):
        h = self._pit_plane()
        ro = R.reading(h, 0, self._grass(h), outlets=[[3, 4]])
        self.assertEqual(ro["cells"], {"grass": 49})

    def test_a_tie_takes_the_longer_branch(self):
        h = [[9, 9, 9, 9, 9, 9, 9],
             [0, 4, 9, 9, 9, 9, 9],
             [9, 5, 4, 3, 2, 1, 0],
             [9, 9, 9, 9, 9, 9, 9]]
        covers = self._grass(h)
        ro = R.reading(h, 0, covers)                         # (2,1)=5 ties: west-north (1,1)=4 and east (2,2)=4
        self.assertEqual(ro["path"]["m"], 6)                 # east: (2,1) .. (2,6), six cells, longer than three

    def test_an_all_edge_lot_reads_a_one_cell_flat_path(self):
        h = [[1, 1], [1, 1]]
        self.assertEqual(R.reading(h, 3, self._grass(h)), {"cells": {"grass": 4}, "stored": 0,
                                                            "path": {"m": 1, "drop": 0, "drop_units": 0, "per_m": 1,
                                                                     "covers": ["grass"]}})

    # v7: the path carries the fall it measured, drop_units height units at per_m to the metre, beside the floored drop
    # (a fall under a metre is a gentle slope, never flat).

    @staticmethod
    def _ramp(n=8):
        return [[43 - 6 * c for c in range(n)] for _ in range(n)]

    def test_a_gentle_ramp_carries_its_fall_in_height_units_though_it_floors_to_no_whole_metre(self):
        h = self._ramp()                                     # (r,1) at 37 runs east to the edge at 1: 36 units, 0.75 m
        ro = R.reading(h, 2, self._grass(h), per_m=48)
        self.assertEqual(ro["path"], {"m": 7, "drop": 0, "drop_units": 36, "per_m": 48, "covers": ["grass"]})

    def test_a_submerged_start_falls_from_its_waters_level_in_height_units(self):
        h = [[9, 9, 9, 9, 9], [9, 2, 4, 1, 0], [9, 9, 9, 9, 9]]
        ro = R.reading(h, 2, self._grass(h), per_m=3)        # the hollow at 2 fills to its spill at 4; (1,2) drains
        self.assertEqual(ro["stored"], 2)                    # east, so the longest route starts in the lake, at 4
        self.assertEqual(ro["path"], {"m": 4, "drop": 1, "drop_units": 4, "per_m": 3, "covers": ["grass"]})

    def test_the_fall_in_units_does_not_depend_on_per_m_and_the_drop_is_it_floored(self):
        for h, storm in ((self._ramp(), 2), (self._pit_plane(), 0), ([[9, 9, 9, 9, 9], [9, 2, 4, 1, 0], [9] * 5], 2)):
            base = R.reading(h, storm, self._grass(h))["path"]["drop_units"]
            for per in (1, 2, 3, 7, 12, 47, 48, 49, 1000, 2 ** 20):
                p = R.reading(h, storm, self._grass(h), per_m=per)["path"]
                self.assertEqual((p["drop_units"], p["per_m"], p["drop"]), (base, per, base // per), (per, h))

    def test_a_level_route_has_no_fall_in_units_either(self):
        h = [[3, 3, 3], [3, 3, 3], [3, 3, 3]]                # one capacity-0 flat at 3 among 3s: no fall anywhere
        p = R.reading(h, 1, self._grass(h), per_m=48)["path"]
        self.assertEqual((p["drop"], p["drop_units"], p["per_m"]), (0, 0, 48))

    def test_malformed_cases_are_refused(self):
        h = self._pit_plane()
        g = self._grass(h)
        for bad in [dict(storm=-1), dict(storm=True), dict(storm=1.0), dict(covers=g[:-1]),
                    dict(covers=[["Grass"] * 7] + g[1:]), dict(covers=[["x" * 33] * 7] + g[1:]),
                    dict(side_m=0), dict(per_m=True), dict(per_m=2 ** 20 + 1), dict(neighbours=8)]:
            kw = dict(storm=0, covers=g)
            kw.update(bad)
            with self.assertRaises(R.CaseError, msg=repr(bad)):
                R.reading(h, **kw)

    def test_the_reading_is_what_commission_predicates_reads(self):
        h = self._pit_plane()
        ro = R.reading(h, 0, self._grass(h))
        self.assertEqual(sorted(ro), ["cells", "path", "stored"])
        self.assertEqual(sorted(ro["path"]), ["covers", "drop", "drop_units", "m", "per_m"])   # v7: the exact fall

    def test_the_cli_prints_the_reading_canonically(self):
        import subprocess
        import sys
        import tempfile
        h = self._pit_plane()
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "c.json")
            with open(p, "w") as fh:
                json.dump({"heights": h, "storm": 0, "covers": self._grass(h)}, fh)
            run = subprocess.run([sys.executable, R.__file__, "reading", p], capture_output=True, text=True)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertEqual(run.stdout.strip(), R.canonical(R.reading(h, 0, self._grass(h))))
            with open(p, "w") as fh:
                json.dump({"heights": h, "storm": -1, "covers": self._grass(h)}, fh)
            self.assertEqual(subprocess.run([sys.executable, R.__file__, "reading", p],
                                            capture_output=True, text=True).returncode, 2)


if __name__ == "__main__":
    unittest.main()
