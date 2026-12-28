# flow-route

**Where does the rain go, and which way did it run?** Give it a grid of ground heights and the water standing on each
cell. It finds every hollow in the land from the heights alone, then pours all the water through them: each drop runs
downhill to its hollow or off the edge, each hollow fills to its spill, a full hollow passes what it can't hold on from
its lowest rim, and hollows that spill round into each other become one. You get each lake's cells, whole stock, exact
level and whether it stands at its rim; what left the grid; each cell's depth; and **the passing water** — on every dry
cell, how much ran over it. That last grid is the stream: a brook across level ground, the channel between two ponds,
the run below a dam's spillway.

```
python3 flow-route.py settle case.json
python3 flow-route.py trace case.json      # also every transfer: route, pond-fill, spill, runoff-out
python3 flow-route.py --selftest
```

`case.json` is `{"heights": [[...], ...], "water": [[...], ...]}` — whole numbers, one rectangular shape, water never
negative. The answer is canonical JSON. Every run checks itself: water in equals water held plus water out; every
level holds exactly its stock; every dry cell passes on all it received; every hollow received its stock plus what it
passed on. A breach is a refusal, never an answer.

**Roofs: add `"neighbours": 8`.** By default water moves to four neighbours, which is right for land: with eight, it
would slip between two wall blocks that touch only at a corner. A hip roof's valleys run on the diagonal, though, and
with four neighbours each valley point looks like a hollow, so the stream steps around it and some of the valley's water
leaves the eave beside the valley instead of at its foot. With eight, the valley carries its water down to the corner.
The settled water is the same either way; a roof stands none.

**The design-storm reading: `reading case.json`.** Pour a storm on every cell (`"storm"`, in the heights' water
units), name each cell's ground (`"covers"`: `grass`, `roof`, ...), and it tells you which ground drains away and
how: the contributing cells by cover (water set down on one can reach the edge, through the hollows the storm filled;
a hollow it never filled keeps everything that runs into it), the water still held in filled hollows on that ground,
and the most remote route to the edge with its length, drop and covers. That is exactly the runoff reading the
`commission-predicates` gift judges a peak goal from, so one can feed the other. `"side_m"` (metres per cell) and
`"per_m"` (height units per metre) turn the route into metres; the drop is rounded down.

Not all ground sheds alike. `"storm"` may be one depth for every cell, or a grid in the heights' shape with each cell's own:
more where thin soil lies over rock, nearly all of it on a roof. flow-route doesn't work out what soaks in; you hand it what
runs off (the `curve-number` gift gives that).

```
python3 flow-route.py reading case.json   # {"heights", "storm", "covers", optional "outlets", "side_m", "per_m"}
```

It is The Plat's water router, and it is checked byte for byte against a second opinion it did not write: the
`water-oracle` gift, which finds the same resting water by a different method.

**In a browser, or in Node: `flow-route.js`.** The same router in JavaScript, answer for answer, so a page can work out
the water on any lot as the player watches. It is held to the Python byte for byte: every case in the Plumb's corpora
and thousands of random lots give the same canonical answer from both (`plumb/conform_js.py`).

```
node flow-route.js settle case.json        # also trace, reading, --selftest
```

```js
const F = window.ForestGifts['flow-route'];                // or require('./flow-route.js') in Node
const lake = F.settle(heights, water);                     // {trace, pointers, outlets, neighbours, passing, ticks} as options; passing: false and ticks: false make a big pour two or three times quicker
const r = F.reading(heights, storm, covers, { per_m: 12 });
```

A malformed case throws `F.CaseError`. The JavaScript twin takes safe integers only (every height and amount, and the
total water, within ±2^53 − 1) and cannot tell a JSON `2.0` from `2`; the Python takes any whole number.

**What it does not do.** flow-route says where still water comes to rest on a grid of heights and which transfers took it there; it does not model how fast water moves, rain rates, soaking into the ground, evaporation or ice, and its ticks count transfers, not time.

MIT License. Python 3 standard library only; the JavaScript twin uses nothing but the language. No network, no
randomness, no clock.
