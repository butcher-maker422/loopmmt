#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""
rank-fold — line a stream of numbers up and read the order statistics off it: the
median (by a rule you name), any quantile (by a method you name), and where a value
sits in the stream.

WHY THIS EXISTS
    A median looks like one thing and is three. With an even count there is no middle
    value, so a program must choose: the mean of the two middle values (what Python's
    statistics.median returns), the lower of them (statistics.median_low: always a
    value that was observed), or the higher (statistics.median_high). Quantiles have
    the same problem with more choices. A house that hand-rolls `sorted(xs)[len(xs)//2]`
    in one tool and `(xs[m-1] + xs[m]) / 2` in the next has two medians that disagree
    on every even-length list and nobody notices. rank-fold makes the choice a word
    you write down, so two readers that say `median_low` agree to the byte.

WHAT IT IS (and is not)
    It is an exact, whole-list order-statistic reader: it sorts the numbers you give
    it and indexes them by a named rule. It is NOT a streaming sketch (it holds every
    value; for a running mean or variance use running-stats, for counts per bucket
    histogram-fold, for the k largest topk-fold), NOT interpolating unless you ask
    (the default quantile method returns a value that was observed), and NOT a
    change-point detector. A NaN or an infinity is refused, never sorted: a NaN has
    no place in an order.

PRINTED EDGE
    rank-fold is an exact order-statistic reader over the whole list, not a streaming sketch, not an interpolating
    quantile, and not a change-point detector; it refuses NaN and infinity rather than sort them.

THE RULES (each a pure function of the multiset of values: order of input never matters)
    median(xs, rule)
        mean   the mean of the two middle values on an even count, the middle value
               on an odd count (statistics.median)
        low    the lower middle value (statistics.median_low)
        high   the higher middle value (statistics.median_high)
    quantile(xs, q, method), 0 <= q <= 1
        floor-rank    s[min(n-1, floor(q*n))] where floor is int() of the float
                      product q*n: a value that was observed. The tenth percentile
                      of ten numbers is the second smallest.
        nearest-rank  s[max(0, ceil(q*n) - 1)]: the smallest value with at least
                      q*n values at or below it (the textbook nearest-rank).
    share_at_or_below(value, xs)
        the share of xs that is <= value, in [0, 1] (the empirical CDF at value)
    Every function answers None for an empty list (there is no order statistic of
    nothing) and raises ValueError for a NaN, an infinity, a bool, or a non-number.

THE FOLD (the CLI)
    rank-fold.py [--q 0.1 --q 0.9 ...] [--method floor-rank|nearest-rank] [FILE]
    Reads one finite JSON number per non-blank line (stdin when no FILE; a trailing
    \\r is trimmed) and prints one compact JSON record, keys sorted:
        {"count", "max", "median", "median_high", "median_low", "min", "quantiles"}
    with "quantiles" mapping each requested q (as written) to its value. An empty
    stream prints count 0 and nulls. Exit 0, or 2 with one line on stderr for a bad
    line, a bad q, a missing file or an unknown option.

    python3 rank-fold.py --selftest    run the built-in checks and exit
"""
import json
import math
import sys

MEDIAN_RULES = ("mean", "low", "high")
QUANTILE_METHODS = ("floor-rank", "nearest-rank")


def _checked(values):
    """The values as a sorted list, refusing anything that has no place in an order."""
    out = []
    for v in values:
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            raise ValueError("not a number: %r" % (v,))
        if isinstance(v, float) and not math.isfinite(v):
            raise ValueError("not a finite number: %r" % (v,))
        out.append(v)
    out.sort()
    return out


def median(values, rule="mean"):
    """The median of `values` by `rule` (mean | low | high); None when there are none."""
    if rule not in MEDIAN_RULES:
        raise ValueError("unknown median rule %r (one of %s)" % (rule, ", ".join(MEDIAN_RULES)))
    s = _checked(values)
    n = len(s)
    if not n:
        return None
    if n % 2:
        return s[n // 2]
    if rule == "low":
        return s[n // 2 - 1]
    if rule == "high":
        return s[n // 2]
    return (s[n // 2 - 1] + s[n // 2]) / 2


def quantile(values, q, method="floor-rank"):
    """The q-quantile of `values` by `method` (floor-rank | nearest-rank); None when there are none."""
    if method not in QUANTILE_METHODS:
        raise ValueError("unknown quantile method %r (one of %s)" % (method, ", ".join(QUANTILE_METHODS)))
    if isinstance(q, bool) or not isinstance(q, (int, float)) or not 0 <= q <= 1:
        raise ValueError("q must be a number from 0 to 1, got %r" % (q,))
    s = _checked(values)
    n = len(s)
    if not n:
        return None
    if method == "floor-rank":
        return s[min(n - 1, int(q * n))]
    return s[max(0, math.ceil(q * n) - 1)]


def share_at_or_below(value, values):
    """The share of `values` at or below `value`, in [0, 1]; None when there are none."""
    s = _checked(values)
    if not s:
        return None
    _checked([value])
    return sum(1 for x in s if x <= value) / len(s)


def parse_stream(text):
    """One finite JSON number per non-blank line -> list. ValueError names the bad line."""
    values = []
    for number, line in enumerate(text.split("\n"), 1):
        line = line[:-1] if line.endswith("\r") else line
        if not line.strip():
            continue
        try:
            v = json.loads(line)
        except ValueError:
            raise ValueError("line %d: not JSON: %r" % (number, line[:60]))
        try:
            _checked([v])
        except ValueError as e:
            raise ValueError("line %d: %s" % (number, e))
        values.append(v)
    return values


def fold(values, qs=(), method="floor-rank"):
    """The record for a list of numbers: count, min, max, the three medians, and each requested quantile."""
    s = _checked(values)
    return {
        "count": len(s),
        "max": s[-1] if s else None,
        "median": median(s, "mean"),
        "median_high": median(s, "high"),
        "median_low": median(s, "low"),
        "min": s[0] if s else None,
        "quantiles": {str(q): quantile(s, q, method) for q in qs},
    }


def _selftest():
    import statistics
    import random
    fails = []
    check = lambda cond, what: cond or fails.append(what)
    rng = random.Random(20261202)
    for n in list(range(1, 12)) + [40, 41, 100]:
        xs = [rng.choice([rng.randint(-50, 50), rng.uniform(-1e3, 1e3)]) for _ in range(n)]
        ys = xs[::-1]
        check(median(xs) == statistics.median(xs), "median mean vs statistics.median n=%d" % n)
        check(median(xs, "low") == statistics.median_low(xs), "median low n=%d" % n)
        check(median(xs, "high") == statistics.median_high(xs), "median high n=%d" % n)
        check(median(ys) == median(xs), "median order-free n=%d" % n)
    check(median([]) is None and quantile([], 0.5) is None and share_at_or_below(1, []) is None, "empty is None")
    check(quantile(list(range(10)), 0.1) == 1, "floor-rank p10 of 0..9 is 1")
    check(quantile(list(range(10)), 0.1, "nearest-rank") == 0, "nearest-rank p10 of 0..9 is 0")
    check(quantile([5, 1, 3], 1) == 5 and quantile([5, 1, 3], 0) == 1, "q=0 and q=1 are the extremes")
    check(share_at_or_below(3, [1, 2, 3, 4]) == 0.75, "share at or below")
    for bad in ([float("nan")], [float("inf")], [True], ["1"], [None]):
        try:
            median(bad)
            fails.append("accepted %r" % (bad,))
        except ValueError:
            pass
    rec = fold(parse_stream("4\n1\r\n\n3\n2\n"), (0.5,))
    check(rec == {"count": 4, "max": 4, "median": 2.5, "median_high": 3, "median_low": 2, "min": 1,
                  "quantiles": {"0.5": 3}}, "fold record")
    for f in fails:
        print("FAIL", f)
    print("SELFTEST %s (%d failure(s))" % ("GREEN" if not fails else "RED", len(fails)))
    return 0 if not fails else 1


def main(argv):
    qs, method, path = [], "floor-rank", None
    args = list(argv)
    if args in (["--help"], ["-h"]):
        print(__doc__)
        return 0
    if args == ["--selftest"]:
        return _selftest()
    try:
        while args:
            a = args.pop(0)
            if a == "--q":
                raw = args.pop(0) if args else ""
                try:
                    q = float(raw)
                except ValueError:
                    raise ValueError("--q needs a number from 0 to 1, got %r" % raw)
                if not 0 <= q <= 1:
                    raise ValueError("--q needs a number from 0 to 1, got %r" % raw)
                qs.append((raw, q))
            elif a == "--method":
                method = args.pop(0) if args else ""
                if method not in QUANTILE_METHODS:
                    raise ValueError("unknown --method %r (one of %s)" % (method, ", ".join(QUANTILE_METHODS)))
            elif a.startswith("-"):
                raise ValueError("unknown option %r" % a)
            elif path is not None:
                raise ValueError("one FILE at most")
            else:
                path = a
        if path is None:
            text = sys.stdin.read()
        else:
            with open(path, encoding="utf-8") as fh:
                text = fh.read()
        values = parse_stream(text)
        rec = fold(values, (), method)
        rec["quantiles"] = {raw: quantile(values, q, method) for raw, q in qs}
    except (ValueError, OSError) as e:
        print("rank-fold: %s" % e, file=sys.stderr)
        return 2
    print(json.dumps(rec, sort_keys=True, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
