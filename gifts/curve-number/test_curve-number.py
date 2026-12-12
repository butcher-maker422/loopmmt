#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""test_curve-number.py — the battery for curve-number.py, a drift-check against oracles the gift did not make.

Run:  python3 test_curve-number.py        (exit 0 when every check passes)

THE ORACLES (none of them is the gift's own arithmetic re-run)
  1. TR-55's printed Table 2-1 (210-VI-TR-55, 2nd ed., June 1986, p. 2-3): runoff depth in inches for rainfall 1, 2, 3
     and 5 inches at CN 60, 70, 80 and 90, printed to two decimals. The gift's exact Q must round to the printed value.
  2. The metric form written the other way: Q = (P - 0.2 S)^2 / (P + 0.8 S) with S = 25400/CN - 254 millimetres
     (TR-55 eq. 2-3, the combined form, in SI), in 80-digit decimals. Not the gift's (P - Ia)^2 / (P - Ia + S) in
     inches scaled by an inch.
  3. The water ledger (the Atlas form nrcs-curve-number -> conservation-law): rain = runoff + what the ground kept,
     exactly, and runoff never exceeds rain.
  4. TR-55 Table 2-2a and 2-2c, transcribed independently below and checked against the gift's table row by row.

THE KNOWN-BAD HALF (real defects of this method, not invented)
  - S left in inches while P is in millimetres or metres (the formula is not unit-homogeneous: S = 1000/CN - 10 is
    in inches). Caught by the metric oracle at every unit.
  - The combined form without its guard: (P - 0.2S)^2 / (P + 0.8S) is positive when P < Ia (the square hides the
    sign), so a light storm "runs off". The gift must give 0 whenever P <= Ia.
  - A float depth: 1/6 m is not a float, and a float carries its binary error into an exact answer. Refused.
"""
import importlib.util
import json
import os
import subprocess
import sys
from decimal import Decimal, getcontext
from fractions import Fraction

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("curve_number", os.path.join(HERE, "curve-number.py"))
cn_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cn_mod)

getcontext().prec = 80
RESULTS = []


def check(name, cond):
    RESULTS.append((name, bool(cond)))


# --- Oracle 1: TR-55 Table 2-1, printed (inches; rainfall rows x CN columns) ---------------------------------------
TABLE_2_1 = {
    (1, 60): "0.00", (1, 70): "0.00", (1, 80): "0.08", (1, 90): "0.32",
    (2, 60): "0.06", (2, 70): "0.24", (2, 80): "0.56", (2, 90): "1.09",
    (3, 60): "0.33", (3, 70): "0.71", (3, 80): "1.25", (3, 90): "1.98",
    (5, 60): "1.30", (5, 70): "2.04", (5, 80): "2.89", (5, 90): "3.88",
}


def _q(res):
    return Fraction(res["q"])


def test_table_2_1():
    for (p, cn), printed in sorted(TABLE_2_1.items()):
        r = cn_mod.runoff(p, cn, "in")
        q = _q(r)
        # printed to two decimals: the exact Q lies within half a hundredth of it
        check(f"TR-55 Table 2-1: P {p} in, CN {cn} rounds to the printed {printed} in",
              r["ok"] and abs(q - Fraction(printed)) <= Fraction(1, 200))


# --- Oracle 2: the metric combined form, the other way round ------------------------------------------------------
def metric_q_mm(p_mm, cn):
    p = Decimal(p_mm.numerator) / Decimal(p_mm.denominator)
    c = Decimal(cn.numerator) / Decimal(cn.denominator)
    s = Decimal(25400) / c - Decimal(254)
    if p <= Decimal("0.2") * s:
        return Decimal(0)
    return (p - Decimal("0.2") * s) ** 2 / (p + Decimal("0.8") * s)


def dec(fr):
    return Decimal(fr.numerator) / Decimal(fr.denominator)


TO_MM = {"mm": Fraction(1), "m": Fraction(1000), "in": Fraction(254, 10)}


def test_metric_oracle():
    depths = [Fraction(0), Fraction(1, 6), Fraction(1, 10), Fraction(3, 1000), Fraction(254, 100), Fraction(7, 2),
              Fraction(41, 12), Fraction(500)]
    cns = [Fraction(30), Fraction(39), Fraction(55), Fraction(61), Fraction(74), Fraction(80), Fraction(98),
           Fraction(100), Fraction(147, 2), Fraction(1)]
    n = 0
    for unit, k in TO_MM.items():
        for d in depths:
            for c in cns:
                r = cn_mod.runoff(d, c, unit)
                want = metric_q_mm(d * k, c)
                got = dec(_q(r) * k)
                n += 1
                check(f"metric oracle: P {d} {unit}, CN {c}", r["ok"] and abs(got - want) < Decimal("1e-60"))
    check(f"metric oracle covered {n} cases across three units", n == 240)


# --- The design pass's own numbers (RO3, measured 02.1246) ---------------------------------------------------------
def test_design_pass_numbers():
    c = cn_mod.runoff(Fraction(1, 6), 74, "m")
    b = cn_mod.runoff(Fraction(1, 6), 61, "m")
    check("group C lawn, the design storm: Q is 93.0 mm to a tenth", round(float(_q(c) * 1000), 1) == 93.0)
    check("group B lawn, the design storm: Q is 60.7 mm to a tenth", round(float(_q(b) * 1000), 1) == 60.7)
    check("group C at 144 units a metre floors to 13 units", (_q(c) * 144).__floor__() == 13)
    check("group B at 144 units a metre floors to 8 units, not 9", (_q(b) * 144).__floor__() == 8)


# --- Oracle 3: the water ledger -------------------------------------------------------------------------------------
def test_ledger():
    for p in [Fraction(0), Fraction(1, 6), Fraction(2), Fraction(99, 7)]:
        for c in [30, 61, 74, 98, 100]:
            for unit in ("m", "mm", "in"):
                r = cn_mod.runoff(p, c, unit)
                q, kept, pp = Fraction(r["q"]), Fraction(r["kept"]), Fraction(r["p"])
                check(f"ledger: rain = runoff + kept (P {p} {unit}, CN {c})", pp == q + kept)
                check(f"ledger: 0 <= runoff <= rain (P {p} {unit}, CN {c})", 0 <= q <= pp)


# --- The known-bad half ---------------------------------------------------------------------------------------------
def test_known_bad():
    # S in inches with P in metres: Ia = 0.2 * (1000/74 - 10) = 0.7027 "metres" would swallow the whole storm
    r = cn_mod.runoff(Fraction(1, 6), 74, "m")
    check("unit bug tripwire: the design storm on group C lawn runs off (S was converted, not left in inches)",
          r["ok"] and r["runs"] and _q(r) > 0)
    # the combined form's hidden sign: P below Ia must give 0
    r = cn_mod.runoff(Fraction(1, 2), 60, "in")  # Ia = 1.333 in
    check("P below Ia gives no runoff (the square does not hide the sign)", r["ok"] and _q(r) == 0 and not r["runs"])
    r = cn_mod.runoff(Fraction(1, 3), 75, "in")  # S = 10/3, Ia = 2/3 exactly: P = Ia/2
    check("P at half of Ia gives none", _q(r) == 0)
    r = cn_mod.runoff(Fraction(2, 3), 75, "in")  # P = Ia exactly
    check("P exactly at Ia gives none, and does not run", _q(r) == 0 and r["runs"] is False)
    r = cn_mod.runoff(1.0 / 6.0, 74, "m")
    check("a float depth is refused, not rounded in", (not r["ok"]) and r["refused"] == "depth")


# --- Exactness --------------------------------------------------------------------------------------------------------
def test_exact():
    r = cn_mod.runoff(Fraction(1, 6), 74, "m")
    check("Q is an exact rational (lowest terms, as a string)", r["q"] == str(Fraction(r["q"])))
    s = Fraction(r["s"])
    check("S for CN 74 in metres is exactly (1000/74 - 10) x 0.0254",
          s == (Fraction(1000, 74) - 10) * Fraction(254, 10000))
    check("Ia is exactly a fifth of S", Fraction(r["ia"]) == s / 5)
    r = cn_mod.runoff(Fraction(1, 6), 100, "m")
    check("CN 100: S is 0 and all the rain runs off", r["s"] == "0" and r["q"] == "1/6")
    r = cn_mod.runoff(0, 74, "mm")
    check("no rain, no runoff", r["q"] == "0" and r["kept"] == "0")
    check("a string depth reads exactly: '0.1667' is 1667/10000",
          cn_mod.runoff("0.1667", 74, "m")["p"] == "1667/10000")
    check("'1/6' and Fraction(1, 6) read the same", cn_mod.runoff("1/6", 74, "m") == cn_mod.runoff(Fraction(1, 6), 74, "m"))
    check("a rational CN (a composite) is accepted: 147/2",
          cn_mod.runoff("1/6", "147/2", "m")["ok"] and cn_mod.runoff("1/6", "147/2", "m")["cn"] == "147/2")


# --- Refusals ---------------------------------------------------------------------------------------------------------
def test_refusals():
    cases = [
        ((Fraction(1, 6), 74, "ft"), "unit"),
        ((Fraction(1, 6), 74, ""), "unit"),
        ((Fraction(1, 6), 74, None), "unit"),
        ((Fraction(-1, 6), 74, "m"), "depth"),
        (("1e3", 74, "m"), "depth"),
        (("-0.5", 74, "m"), "depth"),
        (("1/0", 74, "m"), "depth"),
        ((True, 74, "m"), "depth"),
        ((float("nan"), 74, "m"), "depth"),
        ((Fraction(1, 6), 0, "m"), "cn-range"),
        ((Fraction(1, 6), 101, "m"), "cn-range"),
        ((Fraction(1, 6), "1/2", "m"), "cn-range"),
        ((Fraction(1, 6), 74.0, "m"), "cn-range"),
        ((Fraction(1, 6), "abc", "m"), "cn-range"),
    ]
    for args, law in cases:
        r = cn_mod.runoff(*args)
        check(f"refused {args!r} under {law}", (not r["ok"]) and r["refused"] == law and r.get("why"))
    for cond in ("dry", "wet", "frozen"):
        r = cn_mod.runoff(Fraction(1, 6), 74, "m", condition=cond)
        check(f"condition {cond} refused, said plainly", (not r["ok"]) and r["refused"] == "condition" and cond in r["why"])
    r = cn_mod.runoff(Fraction(1, 6), 74, "m", condition="average")
    check("condition average is the table's and is accepted", r["ok"])
    r = cn_mod.runoff(Fraction(1, 6), 74, "m", condition="soggy")
    check("an unknown condition is refused", (not r["ok"]) and r["refused"] == "condition")


# --- Oracle 4: the table, transcribed independently -----------------------------------------------------------------
# TR-55 Table 2-2a (urban areas) and 2-2c (other agricultural lands), A B C D, average runoff condition, Ia = 0.2S.
# "*" marks TR-55 footnote 4 of 2-2c: actual CN below 30, use 30.
INDEPENDENT = """
2-2a open-space-poor 68 79 86 89
2-2a open-space-fair 49 69 79 84
2-2a open-space-good 39 61 74 80
2-2a impervious 98 98 98 98
2-2a street-paved-curbs-sewers 98 98 98 98
2-2a street-paved-open-ditches 83 89 92 93
2-2a street-gravel 76 85 89 91
2-2a street-dirt 72 82 87 89
2-2a commercial 89 92 94 95
2-2a industrial 81 88 91 93
2-2a residential-1-8-acre 77 85 90 92
2-2a residential-1-4-acre 61 75 83 87
2-2a residential-1-3-acre 57 72 81 86
2-2a residential-1-2-acre 54 70 80 85
2-2a residential-1-acre 51 68 79 84
2-2a residential-2-acre 46 65 77 82
2-2a newly-graded 77 86 91 94
2-2c pasture-poor 68 79 86 89
2-2c pasture-fair 49 69 79 84
2-2c pasture-good 39 61 74 80
2-2c meadow 30 58 71 78
2-2c brush-poor 48 67 77 83
2-2c brush-fair 35 56 70 77
2-2c brush-good 30* 48 65 73
2-2c woods-grass-poor 57 73 82 86
2-2c woods-grass-fair 43 65 76 82
2-2c woods-grass-good 32 58 72 79
2-2c woods-poor 45 66 77 83
2-2c woods-fair 36 60 73 79
2-2c woods-good 30* 55 70 77
2-2c farmsteads 59 74 82 86
"""


def test_table():
    rows = [ln.split() for ln in INDEPENDENT.strip().splitlines()]
    covers = {r["cover"] for r in cn_mod.TABLE}
    check("the table holds exactly the transcribed covers", covers == {r[1] for r in rows})
    for tbl, cover, *vals in rows:
        for g, v in zip("ABCD", vals):
            r = cn_mod.cn(cover, g)
            floor = v.endswith("*")
            check(f"Table {tbl} {cover} group {g} is {v}",
                  r["ok"] and r["cn"] == int(v.rstrip("*")) and r["table"] == tbl and r["floor"] is floor)
    check("an unknown cover is refused", cn_mod.cn("lawn", "C")["refused"] == "cover")
    check("group E is refused", cn_mod.cn("meadow", "E")["refused"] == "group")
    check("a dual group (C/D, drained vs undrained) is refused, not guessed", cn_mod.cn("meadow", "C/D")["refused"] == "group")
    check("the source is named", "210-VI-TR-55" in cn_mod.SOURCE and "June 1986" in cn_mod.SOURCE)
    readme = " ".join(open(os.path.join(HERE, "README.md")).read().split())
    check("the printed edge ships in the README, word for word", " ".join(cn_mod.EDGE.split()) in readme)
    doc = " ".join(cn_mod.__doc__.split())
    check("the printed edge ships in the header, word for word", " ".join(cn_mod.EDGE.split()) in doc)


# --- The CLI --------------------------------------------------------------------------------------------------------
def run(*args):
    return subprocess.run([sys.executable, os.path.join(HERE, "curve-number.py"), *args], capture_output=True, text=True)


def test_cli():
    p = run("runoff", "1/6", "74", "m")
    check("CLI runoff exits 0 with canonical JSON", p.returncode == 0 and json.loads(p.stdout)["q"] == cn_mod.runoff(Fraction(1, 6), 74, "m")["q"])
    check("CLI output is canonical (sorted keys, no spaces)", p.stdout.strip() == json.dumps(json.loads(p.stdout), sort_keys=True, separators=(",", ":")))
    p = run("runoff", "1/6", "74", "ft")
    check("CLI refusal exits 1", p.returncode == 1 and json.loads(p.stdout)["refused"] == "unit")
    p = run("runoff", "1/6", "74", "m", "--condition", "frozen")
    check("CLI --condition frozen exits 1", p.returncode == 1)
    p = run("cn", "open-space-good", "C")
    check("CLI cn reads the table", p.returncode == 0 and json.loads(p.stdout)["cn"] == 74)
    p = run("table")
    check("CLI table prints one JSON line per row", p.returncode == 0 and len(p.stdout.strip().splitlines()) == len(cn_mod.TABLE))
    p = run("runoff", "1/6")
    check("CLI usage error exits 2", p.returncode == 2)
    p = run("--selftest")
    check("CLI --selftest exits 0", p.returncode == 0)


def main():
    for t in (test_table_2_1, test_metric_oracle, test_design_pass_numbers, test_ledger, test_known_bad, test_exact,
              test_refusals, test_table, test_cli):
        try:
            t()
        except Exception as exc:  # a crash is a failure, named
            RESULTS.append((f"{t.__name__} crashed: {type(exc).__name__}: {exc}", False))
    bad = [n for n, ok in RESULTS if not ok]
    for n in bad:
        print("FAIL", n)
    print(f"curve-number battery: {len(RESULTS) - len(bad)}/{len(RESULTS)} pass")
    return 0 if not bad else 1


if __name__ == "__main__":
    sys.exit(main())
