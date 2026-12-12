#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""
curve-number — How much of a storm runs off the ground, and how much does the ground keep?

Give it a storm's rainfall depth P, a curve number CN and the unit P is in, and it says how deep the runoff Q is, by
the NRCS (SCS) curve number method as TR-55 prints it, exactly: P and CN are read as rationals and every answer is an
exact fraction in P's own unit. It also carries TR-55's curve-number tables for urban and other agricultural land
(Table 2-2a, Table 2-2c) as data, so a cover and a hydrologic soil group give the CN.

THE METHOD (TR-55, 210-VI-TR-55, 2nd ed., June 1986, chapter 2)
    S  = 1000/CN - 10                 inches: the most the ground can keep once runoff starts (eq. 2-4)
    Ia = 0.2 S                        the initial abstraction: what is kept before any runs off (eq. 2-2)
    Q  = (P - Ia)^2 / (P - Ia + S)    when P > Ia; otherwise Q = 0 (eq. 2-1)
    S is in inches whatever unit P is in, so the gift converts S (1 in = 0.0254 m exactly) into P's unit before it
    uses it: leaving S in inches while P is in millimetres is the method's classic bug.
    kept = P - Q, so rain = runoff + what the ground kept, exactly.

USAGE
    curve-number.py runoff P CN UNIT [--condition average]    canonical JSON; exit 0 ok, 1 refused, 2 usage
    curve-number.py cn COVER GROUP                             the table's CN for a cover and a soil group (A-D)
    curve-number.py table                                      every table row, one JSON line each
    curve-number.py --selftest                                 the built-in checks (exit 0 all pass)
    P     a depth >= 0: a whole number, a fraction "1/6" or a decimal "0.1667" (no sign, no exponent). As a Python
          call, an int or a Fraction too; a float is refused (it carries its binary error into an exact answer).
    CN    a rational from 1 to 100 (a composite CN may be a fraction, e.g. "147/2").
    UNIT  m, mm or in. Required: the method is not unit-free.

THE READING
    {"ok": true, "version": "v1", "unit", "condition": "average", "p", "cn", "s", "ia", "q", "kept", "runs"}
    p, cn, s, ia, q and kept are exact rationals written "n" or "n/d" in lowest terms, in UNIT (cn has no unit).
    runs is true when P > Ia (some of the storm runs off), false otherwise.
    A refusal: {"ok": false, "version": "v1", "refused": <law>, "why": <plain words>}, the law one of
    unit · depth · cn-range · condition (and, for cn, cover · group).

THE PRINTED EDGE
    curve-number says how deep a storm's runoff is from its depth and a curve number, by TR-55's equations with
    Ia = 0.2 S, exactly; it does NOT say how fast the water comes or when it peaks (no clock: it is a volume
    method), route water over land, adjust CN for dry, wet or frozen ground (it refuses them), use the revised
    Ia = 0.05 S (whose CNs differ), carry TR-55's Table 2-2b (cultivated land), 2-2d (arid rangeland) or the
    Western desert rows of 2-2a, or pick a soil group for a place.

THE TABLE
    TR-55 Table 2-2a (urban areas) and Table 2-2c (other agricultural lands), average runoff condition, Ia = 0.2 S,
    A B C D. Where TR-55 marks a CN as below 30 ("use CN = 30", Table 2-2c footnote 4) the row carries 30 and
    floor: true. A dual group (C/D: drained vs undrained) is the caller's to resolve; it is refused, not guessed.

Zero dependencies. MIT. A twin in JavaScript (curve-number.js) gives the same readings, byte for byte.
"""
import json
import re
import sys
from fractions import Fraction

VERSION = "v1"
EDGE = ("curve-number says how deep a storm's runoff is from its depth and a curve number, by TR-55's equations with "
        "Ia = 0.2 S, exactly; it does NOT say how fast the water comes or when it peaks (no clock: it is a volume method), "
        "route water over land, adjust CN for dry, wet or frozen ground (it refuses them), use the revised Ia = 0.05 S "
        "(whose CNs differ), carry TR-55's Table 2-2b (cultivated land), 2-2d (arid rangeland) or the Western desert rows "
        "of 2-2a, or pick a soil group for a place.")
SOURCE = ("USDA NRCS, Urban Hydrology for Small Watersheds, Technical Release 55 (210-VI-TR-55), 2nd ed., June 1986, "
          "chapter 2: equations 2-1 to 2-4, Table 2-2a (urban areas) and Table 2-2c (other agricultural lands)")

# metres per unit, exact; an inch is 0.0254 m by definition (1959)
UNITS = {"m": Fraction(1), "mm": Fraction(1, 1000), "in": Fraction(127, 5000)}
IA_RATIO = Fraction(1, 5)
CONDITIONS = {
    "average": None,
    "dry": "the table's CNs are for average runoff condition; dry ground needs an adjusted CN the gift does not make",
    "wet": "the table's CNs are for average runoff condition; wet ground needs an adjusted CN the gift does not make",
    "frozen": "frozen ground is outside the curve number method: the ground's keeping is not a CN the gift can give",
}

# TR-55 Table 2-2a and 2-2c: (table, cover, label, A, B, C, D, floor_on_A)
_ROWS = [
    ("2-2a", "open-space-poor", "Open space (lawns, parks, golf courses, cemeteries), poor condition (grass cover < 50%)", 68, 79, 86, 89, False),
    ("2-2a", "open-space-fair", "Open space, fair condition (grass cover 50% to 75%)", 49, 69, 79, 84, False),
    ("2-2a", "open-space-good", "Open space, good condition (grass cover > 75%)", 39, 61, 74, 80, False),
    ("2-2a", "impervious", "Impervious areas: paved parking lots, roofs, driveways (excluding right-of-way)", 98, 98, 98, 98, False),
    ("2-2a", "street-paved-curbs-sewers", "Streets and roads: paved, curbs and storm sewers (excluding right-of-way)", 98, 98, 98, 98, False),
    ("2-2a", "street-paved-open-ditches", "Streets and roads: paved, open ditches (including right-of-way)", 83, 89, 92, 93, False),
    ("2-2a", "street-gravel", "Streets and roads: gravel (including right-of-way)", 76, 85, 89, 91, False),
    ("2-2a", "street-dirt", "Streets and roads: dirt (including right-of-way)", 72, 82, 87, 89, False),
    ("2-2a", "commercial", "Urban districts: commercial and business (85% impervious)", 89, 92, 94, 95, False),
    ("2-2a", "industrial", "Urban districts: industrial (72% impervious)", 81, 88, 91, 93, False),
    ("2-2a", "residential-1-8-acre", "Residential districts, 1/8 acre or less (town houses) (65% impervious)", 77, 85, 90, 92, False),
    ("2-2a", "residential-1-4-acre", "Residential districts, 1/4 acre (38% impervious)", 61, 75, 83, 87, False),
    ("2-2a", "residential-1-3-acre", "Residential districts, 1/3 acre (30% impervious)", 57, 72, 81, 86, False),
    ("2-2a", "residential-1-2-acre", "Residential districts, 1/2 acre (25% impervious)", 54, 70, 80, 85, False),
    ("2-2a", "residential-1-acre", "Residential districts, 1 acre (20% impervious)", 51, 68, 79, 84, False),
    ("2-2a", "residential-2-acre", "Residential districts, 2 acres (12% impervious)", 46, 65, 77, 82, False),
    ("2-2a", "newly-graded", "Developing urban areas: newly graded areas (pervious areas only, no vegetation)", 77, 86, 91, 94, False),
    ("2-2c", "pasture-poor", "Pasture, grassland or range, poor condition", 68, 79, 86, 89, False),
    ("2-2c", "pasture-fair", "Pasture, grassland or range, fair condition", 49, 69, 79, 84, False),
    ("2-2c", "pasture-good", "Pasture, grassland or range, good condition", 39, 61, 74, 80, False),
    ("2-2c", "meadow", "Meadow: continuous grass, protected from grazing, generally mowed for hay", 30, 58, 71, 78, False),
    ("2-2c", "brush-poor", "Brush (brush-weed-grass mixture, brush the major element), poor condition", 48, 67, 77, 83, False),
    ("2-2c", "brush-fair", "Brush, fair condition", 35, 56, 70, 77, False),
    ("2-2c", "brush-good", "Brush, good condition", 30, 48, 65, 73, True),
    ("2-2c", "woods-grass-poor", "Woods-grass combination (orchard or tree farm), poor condition", 57, 73, 82, 86, False),
    ("2-2c", "woods-grass-fair", "Woods-grass combination, fair condition", 43, 65, 76, 82, False),
    ("2-2c", "woods-grass-good", "Woods-grass combination, good condition", 32, 58, 72, 79, False),
    ("2-2c", "woods-poor", "Woods, poor condition", 45, 66, 77, 83, False),
    ("2-2c", "woods-fair", "Woods, fair condition", 36, 60, 73, 79, False),
    ("2-2c", "woods-good", "Woods, good condition", 30, 55, 70, 77, True),
    ("2-2c", "farmsteads", "Farmsteads: buildings, lanes, driveways and surrounding lots", 59, 74, 82, 86, False),
]
TABLE = [{"table": t, "cover": c, "label": lab, "cn": {"A": a, "B": b, "C": cc, "D": d}, "floor_a": f}
         for (t, c, lab, a, b, cc, d, f) in _ROWS]
_BY_COVER = {r["cover"]: r for r in TABLE}

_NUM = re.compile(r"^(?:(\d+)/(\d+)|(\d+)|(\d*)\.(\d+)|(\d+)\.)$")


def rational(x):
    """Read x as an exact non-negative rational, or None. An int, a Fraction, or a string in the grammar
    N | N/D | N.F | .F | N.  (digits only: no sign, no exponent, no spaces). bool and float are never read."""
    if isinstance(x, bool):
        return None
    if isinstance(x, int):
        return Fraction(x)
    if isinstance(x, Fraction):
        return x
    if not isinstance(x, str):
        return None
    m = _NUM.match(x)
    if not m:
        return None
    num, den, whole, ip, fp, ip2 = m.groups()
    if num is not None:
        return None if int(den) == 0 else Fraction(int(num), int(den))
    if whole is not None:
        return Fraction(int(whole))
    if fp is not None:
        return Fraction(int(ip or "0") * 10 ** len(fp) + int(fp), 10 ** len(fp))
    return Fraction(int(ip2))


def canon(fr):
    """A rational as the reading writes it: "n" for a whole number, "n/d" in lowest terms otherwise."""
    return str(fr.numerator) if fr.denominator == 1 else f"{fr.numerator}/{fr.denominator}"


def _refuse(law, why):
    return {"ok": False, "version": VERSION, "refused": law, "why": why}


def runoff(p, cn, unit, condition="average"):
    """The runoff reading for a storm of depth p (in unit) on ground of curve number cn. Pure; exact."""
    if not isinstance(unit, str) or unit not in UNITS:
        return _refuse("unit", "the unit must be one of m, mm, in; the method is not unit-free")
    if not isinstance(condition, str) or condition not in CONDITIONS:
        return _refuse("condition", "the condition must be average (the table's)")
    if CONDITIONS[condition]:
        return _refuse("condition", f"{condition}: {CONDITIONS[condition]}")
    P = rational(p)
    if P is None or P < 0:
        return _refuse("depth", "the depth must be an exact rational >= 0; a float is not read")
    CN = rational(cn)
    if CN is None or not (1 <= CN <= 100):
        return _refuse("cn-range", "the curve number must be a rational from 1 to 100")
    s_in = Fraction(1000) / CN - 10
    S = s_in * UNITS["in"] / UNITS[unit]
    Ia = IA_RATIO * S
    runs = P > Ia
    Q = (P - Ia) ** 2 / (P - Ia + S) if runs else Fraction(0)
    return {"ok": True, "version": VERSION, "unit": unit, "condition": condition, "p": canon(P), "cn": canon(CN),
            "s": canon(S), "ia": canon(Ia), "q": canon(Q), "kept": canon(P - Q), "runs": runs}


def cn(cover, group):
    """TR-55's curve number for a cover (a row slug) and a hydrologic soil group A, B, C or D."""
    row = _BY_COVER.get(cover) if isinstance(cover, str) else None
    if row is None:
        return _refuse("cover", "no such row in TR-55 Table 2-2a or 2-2c as carried here")
    if group not in ("A", "B", "C", "D"):
        return _refuse("group", "the soil group must be A, B, C or D; a dual group is the caller's to resolve")
    return {"ok": True, "version": VERSION, "cover": cover, "group": group, "cn": row["cn"][group],
            "table": row["table"], "floor": bool(row["floor_a"] and group == "A"), "label": row["label"]}


def dumps(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _selftest():
    ok = True
    r = runoff(Fraction(1, 6), 74, "m")
    ok &= r["ok"] and Fraction(r["q"]) * 144 // 1 == 13
    ok &= runoff(1, 80, "in")["q"] == "1/12"
    ok &= runoff(Fraction(2, 3), 75, "in")["q"] == "0"
    ok &= cn("open-space-good", "C")["cn"] == 74 and cn("woods-good", "A")["floor"] is True
    ok &= not runoff(0.5, 74, "m")["ok"]
    for row in TABLE:
        ok &= all(1 <= v <= 100 for v in row["cn"].values())
    return ok


USAGE = ("usage: curve-number.py runoff P CN UNIT [--condition average] | cn COVER GROUP | table | --selftest\n"
         "  UNIT is m, mm or in. Exit 0 ok, 1 refused, 2 usage.")


def main(argv=None):
    a = sys.argv[1:] if argv is None else argv
    if a in (["--help"], ["-h"]):
        print(__doc__.strip())
        return 0
    if a == ["--selftest"]:
        good = _selftest()
        print("curve-number selftest:", "PASS" if good else "FAIL")
        return 0 if good else 1
    if a == ["table"]:
        for row in TABLE:
            print(dumps(row))
        return 0
    if len(a) == 3 and a[0] == "cn":
        r = cn(a[1], a[2])
        print(dumps(r))
        return 0 if r["ok"] else 1
    if a and a[0] == "runoff" and len(a) in (4, 6):
        condition = "average"
        if len(a) == 6:
            if a[4] != "--condition":
                print(USAGE, file=sys.stderr)
                return 2
            condition = a[5]
        r = runoff(a[1], a[2], a[3], condition=condition)
        print(dumps(r))
        return 0 if r["ok"] else 1
    print(USAGE, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
