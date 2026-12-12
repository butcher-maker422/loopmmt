# curve-number — how much of a storm runs off, and how much the ground keeps

Rain that lands on a lawn mostly soaks in. Rain that lands on a roof mostly doesn't. The NRCS curve number method
puts a number on that: give it a storm's depth and a curve number (a score from 1 to 100 for how readily the ground
sheds water), and it says how deep the runoff is. curve-number does it exactly, the way TR-55 prints it, and carries
TR-55's curve-number tables so a cover and a soil group give you the number.

```
python3 curve-number.py runoff 1/6 74 m      # a 167 mm storm on a good lawn over group C soil
node curve-number.js runoff 1/6 74 m          # the JavaScript twin: the same bytes
python3 curve-number.py cn open-space-good C  # TR-55 Table 2-2a: 74
```

```json
{"cn":"74","condition":"average","ia":"1651/92500","kept":"449975097/6110735000","ok":true,"p":"1/6","q":"1705442209/18332205000","runs":true,"s":"1651/18500","unit":"m","version":"v1"}
```

`q` is the runoff (here 0.0930298… m, about 93.0 mm), `kept` is what the ground kept (`p = q + kept`, exactly), `ia`
is what soaks in before anything runs, `s` is the most the ground can keep. Every number is an exact fraction in your
unit. In inches it reads like TR-55's own Table 2-1: `runoff 1 80 in` gives `"q":"1/12"`, which TR-55 prints as 0.08.

**The method** (TR-55, 210-VI-TR-55, 2nd ed., June 1986): `S = 1000/CN − 10` inches, `Ia = 0.2 S`, and
`Q = (P − Ia)² / (P − Ia + S)` when `P > Ia`, otherwise no runoff.

**Two bugs it is built not to have.** `S` is in inches whatever unit your rain is in; leave it in inches with
millimetres of rain and almost every storm vanishes into the ground. And the combined form
`(P − 0.2S)² / (P + 0.8S)` squares away a light storm's sign, so without its guard a drizzle "runs off".

**The table.** TR-55 Table 2-2a (urban areas: open space, impervious, streets, urban and residential districts,
newly graded land) and Table 2-2c (pasture, meadow, brush, woods-grass, woods, farmsteads), for soil groups A to D.
Where TR-55 says a CN is below 30 and to use 30, the row says `floor: true`. `python3 curve-number.py table` lists
every row.

**Refuses, never guesses:** a missing or unknown unit, a float (1/6 as a float is not 1/6), a signed or exponent
depth, a CN outside 1 to 100, dry, wet or frozen ground, an unknown cover, a soil group outside A to D (a dual
group like C/D is yours to resolve).

curve-number says how deep a storm's runoff is from its depth and a curve number, by TR-55's equations with
Ia = 0.2 S, exactly; it does NOT say how fast the water comes or when it peaks (no clock: it is a volume method),
route water over land, adjust CN for dry, wet or frozen ground (it refuses them), use the revised Ia = 0.05 S (whose
CNs differ), carry TR-55's Table 2-2b (cultivated land), 2-2d (arid rangeland) or the Western desert rows of 2-2a,
or pick a soil group for a place.

Zero dependencies. Python stdlib or plain JavaScript (browser or Node). MIT.
Tests: `python3 test_curve-number.py` and `node test_curve-number.js`.
