# lattice-lookup — which piece goes at each corner of a building

Look at any corner of the block grid: eight cells meet there, and each is filled or not. That is one of 256 patterns,
and the cube's 48 turns and mirrors fold them into **22 classes** — so a style needs at most twenty tiles (empty and
full need none), each authored once and turned or mirrored into place. lattice-lookup names the class at every corner
of a building, says which turn carries a pattern onto its class's tile, and checks a style pack has a tile for every
class the building meets, for its use.

- **classes** — the 22, each with its representative pattern, its orbit size and how many cells it fills.
- **classify P** — a pattern's class, its representative, and the symmetry (an axis permutation and three flips) that
  carries it there; `mirror` says whether that symmetry turns the tile inside out. Of all the symmetries that work, it
  names the lexicographically smallest, so the answer is the same however the group is enumerated.
- **census** — a folded building (massing-store's answer, read as it comes: only `use` and `runs`) to the classes its
  corners meet, with a count and the first corner of each.
- **check** — a style pack `{"v": 1, "style", "tiles": {use: {"1".."20": tile}}}` against a building: complete, or the
  classes still without a tile for its use, each with a corner where it occurs.

```
node lattice-lookup.js classes
node lattice-lookup.js classify 105            # the two tetrahedra: a class of two
node lattice-lookup.js census house.json       # house.json: massing-store's fold answer
node lattice-lookup.js check cape.json house.json   # exit 0 complete, 1 a class has no tile
node test_lattice-lookup.js
```

In a browser: `window.ForestGifts['lattice-lookup'] = { classes, classify, census, check, canonical, GROUP_SIZE, VERSION, EDGE }`.
In Node: `require("./lattice-lookup.js")`.

**Edge.** lattice-lookup names the class at each corner and checks a pack covers them; it does NOT draw a tile, choose
a style, read a roof form, place a building or decide a feature.

MIT. Zero dependencies.
