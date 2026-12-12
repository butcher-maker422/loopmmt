#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""The external battery for rank-fold. Every expectation comes from an oracle the gift did not write:
Python's statistics module for the three medians, and a counting definition for each quantile method (the rank
read straight from its definition, never by indexing a sorted list). Run: python3 test_rank-fold.py"""
import importlib.util
import json
import math
import os
import random
import statistics
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
GIFT = os.path.join(HERE, "rank-fold.py")
spec = importlib.util.spec_from_file_location("rank_fold", GIFT)
RF = importlib.util.module_from_spec(spec)
spec.loader.exec_module(RF)


def oracle_floor_rank(xs, q):
    """The value with exactly k = min(n-1, int(q*n)) values strictly below it, read by counting."""
    k = min(len(xs) - 1, int(q * len(xs)))
    return next(v for v in xs if sum(x < v for x in xs) <= k < sum(x <= v for x in xs))


def oracle_nearest_rank(xs, q):
    """The smallest value with at least ceil(q*n) values at or below it (at least one), read by counting."""
    need = max(1, math.ceil(q * len(xs)))
    return min(v for v in xs if sum(x <= v for x in xs) >= need)


def streams(seed=20261202):
    rng = random.Random(seed)
    for n in list(range(1, 14)) + [29, 30, 64, 101]:
        for kind in ("ints", "floats", "ties"):
            if kind == "ints":
                yield [rng.randint(-1000, 1000) for _ in range(n)]
            elif kind == "floats":
                yield [rng.uniform(-1e6, 1e6) for _ in range(n)]
            else:
                yield [rng.choice([0, 1, 1, 2, 7]) for _ in range(n)]


class Medians(unittest.TestCase):
    def test_each_rule_matches_its_statistics_function(self):
        for xs in streams():
            self.assertEqual(RF.median(xs, "mean"), statistics.median(xs), xs)
            self.assertEqual(RF.median(xs, "low"), statistics.median_low(xs), xs)
            self.assertEqual(RF.median(xs, "high"), statistics.median_high(xs), xs)

    def test_the_three_rules_differ_on_an_even_count_and_agree_on_an_odd_one(self):
        self.assertEqual([RF.median([1, 2, 3, 10], r) for r in RF.MEDIAN_RULES], [2.5, 2, 3])
        self.assertEqual({RF.median([1, 2, 3, 10, 11], r) for r in RF.MEDIAN_RULES}, {3})

    def test_the_answer_is_free_of_input_order(self):
        for xs in streams(7):
            ys = list(xs)
            random.Random(len(xs)).shuffle(ys)
            for rule in RF.MEDIAN_RULES:
                self.assertEqual(RF.median(xs, rule), RF.median(ys, rule))


class Quantiles(unittest.TestCase):
    QS = (0, 0.01, 0.1, 0.25, 0.3, 0.5, 0.75, 0.9, 0.95, 0.99, 1)

    def test_floor_rank_matches_its_counting_definition(self):
        for xs in streams():
            for q in self.QS:
                self.assertEqual(RF.quantile(xs, q, "floor-rank"), oracle_floor_rank(xs, q), (xs, q))

    def test_nearest_rank_matches_its_counting_definition(self):
        for xs in streams():
            for q in self.QS:
                self.assertEqual(RF.quantile(xs, q, "nearest-rank"), oracle_nearest_rank(xs, q), (xs, q))

    def test_the_two_methods_are_different_rules(self):
        # the tenth percentile of 0..9: floor-rank reads index int(1.0) = 1, nearest-rank the first value with one
        # value at or below it
        self.assertEqual(RF.quantile(list(range(10)), 0.1, "floor-rank"), 1)
        self.assertEqual(RF.quantile(list(range(10)), 0.1, "nearest-rank"), 0)

    def test_every_quantile_is_a_value_that_was_observed(self):
        for xs in streams(11):
            for q in self.QS:
                for method in RF.QUANTILE_METHODS:
                    self.assertIn(RF.quantile(xs, q, method), xs)

    def test_q_outside_zero_to_one_is_refused(self):
        for q in (-0.01, 1.01, float("nan"), True, "0.5"):
            with self.assertRaises(ValueError):
                RF.quantile([1, 2, 3], q)


class Edges(unittest.TestCase):
    def test_nothing_has_no_order_statistic(self):
        self.assertIsNone(RF.median([]))
        self.assertIsNone(RF.quantile([], 0.5))
        self.assertIsNone(RF.share_at_or_below(3, []))

    def test_a_value_with_no_place_in_an_order_is_refused(self):
        for bad in (float("nan"), float("inf"), -float("inf"), True, None, "3", [1]):
            with self.assertRaises(ValueError):
                RF.median([1, bad, 2])

    def test_share_at_or_below_is_the_empirical_cdf(self):
        xs = [3, 1, 4, 1, 5, 9, 2, 6]
        for v in (0, 1, 3.5, 9, 10):
            self.assertEqual(RF.share_at_or_below(v, xs), len([x for x in xs if x <= v]) / len(xs))

    def test_an_unknown_rule_or_method_is_refused(self):
        with self.assertRaises(ValueError):
            RF.median([1, 2], "middle")
        with self.assertRaises(ValueError):
            RF.quantile([1, 2], 0.5, "linear")


class Cli(unittest.TestCase):
    def run_cli(self, text, *args):
        return subprocess.run([sys.executable, GIFT, *args], input=text, capture_output=True, text=True)

    def test_the_fold_prints_one_sorted_record(self):
        p = self.run_cli("4\n1\r\n\n3\n2\n", "--q", "0.5", "--q", "0.25")
        self.assertEqual(p.returncode, 0)
        self.assertEqual(json.loads(p.stdout), {"count": 4, "max": 4, "median": 2.5, "median_high": 3,
                                                "median_low": 2, "min": 1, "quantiles": {"0.5": 3, "0.25": 2}})
        self.assertEqual(p.stdout, json.dumps(json.loads(p.stdout), sort_keys=True, separators=(",", ":")) + "\n")

    def test_the_fold_is_byte_identical_across_runs_and_orders(self):
        a = self.run_cli("5\n9\n1\n7\n", "--q", "0.9").stdout
        b = self.run_cli("7\n1\n9\n5\n", "--q", "0.9").stdout
        self.assertEqual(a, b)

    def test_a_bad_line_is_exit_2_naming_the_line(self):
        for text in ("1\nx\n", "1\nNaN\n", "1\n1e999\n", "1\ntrue\n"):
            p = self.run_cli(text)
            self.assertEqual(p.returncode, 2, text)
            self.assertIn("line 2", p.stderr)
            self.assertEqual(p.stdout, "")

    def test_bad_usage_is_exit_2(self):
        for args in (("--q", "2"), ("--q",), ("--method", "linear"), ("--wat",), ("a", "b")):
            self.assertEqual(self.run_cli("1\n", *args).returncode, 2, args)

    def test_the_selftest_is_green(self):
        p = subprocess.run([sys.executable, GIFT, "--selftest"], capture_output=True, text=True)
        self.assertEqual(p.returncode, 0)
        self.assertIn("GREEN", p.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=1)
