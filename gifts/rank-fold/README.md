# rank-fold

**Line a stream of numbers up and read the order statistics off it: the median by a rule you name, any quantile
by a method you name, and where a value sits.**

A median looks like one thing and is three. With an even count there is no middle value, so a program has to
choose: the mean of the two middle values, the lower one, or the higher one. Quantiles have the same choice with
more options. Two programs that each hand-roll "the median" usually disagree on every even-length list, and
nobody notices until two reports print different numbers for the same data. `rank-fold` makes the choice a word
you write down, so two readers that both say `low` agree to the byte.

## What it is (and is not)

It is an **exact, whole-list** order-statistic reader: it sorts the numbers and indexes them by a named rule.
It is **not** a streaming sketch (it holds every value; for a running mean or variance use `running-stats`, for
counts per bucket `histogram-fold`, for the k largest `topk-fold`), **not** interpolating (every quantile it
returns is a value that was in your data), and **not** a change-point detector. A NaN or an infinity is
refused, never sorted: a NaN has no place in an order.

## The rules

| Call | Rule | Answer |
|---|---|---|
| `median(xs, "mean")` | the default | the mean of the two middle values on an even count (Python's `statistics.median`) |
| `median(xs, "low")` | | the lower middle value, always one you observed (`statistics.median_low`) |
| `median(xs, "high")` | | the higher middle value (`statistics.median_high`) |
| `quantile(xs, q, "floor-rank")` | the default | `sorted(xs)[min(n-1, int(q*n))]`: the tenth percentile of ten numbers is the second smallest |
| `quantile(xs, q, "nearest-rank")` | | the smallest value with at least `ceil(q*n)` values at or below it |
| `share_at_or_below(v, xs)` | | the share of `xs` that is `<= v` (the empirical CDF at `v`) |

Every rule depends on the values only, never on their order. Every function answers `None` for an empty list
and raises `ValueError` for a NaN, an infinity, a bool or a non-number.

## The fold

```
$ printf '1\n2\n3\n10\n' | python3 rank-fold.py --q 0.1 --q 0.9
{"count":4,"max":10,"median":2.5,"median_high":3,"median_low":2,"min":1,"quantiles":{"0.1":1,"0.9":10}}
```

One finite JSON number per non-blank line (stdin, or one FILE); a trailing `\r` is trimmed. The record is one
line of compact JSON with sorted keys, so the same numbers in any order print the same bytes. Exit 0, or 2 with
one line on stderr for a bad line, a `q` outside 0..1, an unknown `--method`, a missing file or an unknown
option. `python3 rank-fold.py --selftest` runs the built-in checks.

## Use it from Python

```python
import importlib.util
spec = importlib.util.spec_from_file_location("rank_fold", "rank-fold.py")
rank_fold = importlib.util.module_from_spec(spec); spec.loader.exec_module(rank_fold)
rank_fold.median([1, 2, 3, 10], "low")        # 2
rank_fold.quantile([30, 12, 18, 25, 41], 0.1)  # 12, a value you observed
```

Zero dependencies (the standard library's `json`, `math` and `sys`). MIT licensed.

**Printed edge:** *rank-fold is an exact order-statistic reader over the whole list, not a streaming sketch,
not an interpolating quantile, and not a change-point detector; it refuses NaN and infinity rather than sort
them.*
