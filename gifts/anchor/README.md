# anchor — set a building down on a lot

A building made off-site (massing-store's answer, in story cubes) plus a placement — a block row and column, a facing
of 0 to 3 clockwise quarter turns, and the block height of its story-0 floor — becomes the list of lattice edits that
sets it down, as one act: every story cube mapped onto 4×4×4 lot blocks, and the ground under it cut or filled.

- **The ground meets the building.** In every column it stands in, ground above its lowest block is cut down to it; where
  that lowest block is the base (the lowest story's floor) and the ground is lower, it is filled up. Set low on a slope,
  you get a walkout basement: cut uphill, level base. Under an overhang, lower ground is left open — whether the
  overhang holds is support-check's call.
- **The earth is counted.** `cut` and `fill` in blocks, and an `earth` list of `[row, column, change]` for the water
  ledger.
- **Refused with the cell.** Off the lot, beyond the height band, already placed, another owner's block in the way, a
  block between the ground and the base, a column past the lattice's 256 runs — each named with where.
- **A foundation goes under it** (v1.4). `footing` takes the lot with the building on it, how deep (the place's frost) and how
  much to hollow out, and hands back the wall under its edge: measured from the open ground beside each wall, so it steps
  down a slope; hollow one block for a crawlspace, a story for a basement. Hand it the height of the rock as `root` (v1.5) and a
  wall that meets rock stands on it; `rested` says how many do.
- **It lands.** The edits are the lattice gift's own (`ground` first, then `fill`), so `lattice.apply` takes them as one
  act; the conformance driver lands every placement that way and runs support-check on the result.

```
node anchor.js place lot.json house.json placement.json   # placement.json: {"r":2,"c":3,"facing":1,"z":0}
node anchor.js footing built.json footing.json             # footing.json: {"as":"house.foundation","deep":2,"hollow":0,"owner":"house"}
node test_anchor.js
```

In a browser: `window.ForestGifts.anchor = { place, turn, front, footing, canonical, STORY, VERSION, EDGE }`.
In Node: `require("./anchor.js")`.

**Edge.** anchor maps a building onto a lot and says what that does to the ground; it does NOT judge what holds the
building up, route the water the cut and fill move, draw anything or choose where a building should go.

MIT. Zero dependencies.
