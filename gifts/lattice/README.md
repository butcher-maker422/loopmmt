# lattice — one lot's ground and its buildings on one integer grid

Give it a lot and a list of edits; it gives back what fills every cell. Terrain is the solid below the surface,
buildings are the solid you add, and one function answers both: ground, an owner's block, or air. A building game
that draws on one grid and simulates on another pays for the seam in every path, flood and placement; this is the one
grid.

- **One occupancy function.** `occupant(lattice, r, c, z)` is `"ground"`, an owner id, or `null`. Each column is a few
  sorted runs, the ground first, so a tall lot costs what its features cost, not its height.
- **Two grains.** The block is native; a story is four blocks every way. `story(-1)` is `-1`: a basement is not the
  ground floor.
- **A lot from an area, exactly.** `lotSide({area: "1/4", unit: "acre"})` is 32 blocks a side, 1.21% over; 100 acres
  is 636. Computed on rationals: a float square root is wrong just where it matters, on a tie.
- **Edits are intents, acts are atomic.** `ground`, `fill`, `clear`; a refused edit names its reason, the height and
  the owner it met, and the act lands whole or not at all. Nothing is changed in place.
- **Pin it.** `canonical(lattice)` is one line of JSON, one spelling per lattice; `parse` refuses any other.

```
node lattice.js side --area 1/4 --unit acre                 # {"side":32, ... "deltaBp":121}
printf '%s\n' '{"side":4,"zMin":-8,"zMax":16,"ground":2}' \
  '[{"op":"fill","r":1,"c":1,"lo":2,"hi":10,"owner":"house"}]' | node lattice.js fold
node lattice.js fold --hash < acts.jsonl                    # the sha256 of the canonical lattice
node lattice.js cells < lattice.json | node heatmap-sink.js # the ground as a height map
node test_lattice.js                                        # the battery
```

In a browser: `window.ForestGifts.lattice = { lotSide, create, apply, replay, occupant, column, top, story, storyBox, census, canonical, parse, checkLattice, cells }`.
In Node: `require("./lattice.js")`.

**Edge.** lattice holds one lot's ground heights and solid blocks on one integer grid and answers what fills any cell;
it does NOT decide where a building may stand or what holds it up (that is a placement and a support rule), does NOT
move water, does NOT draw, and does NOT know a place, a calendar, or any unit but the block and the acre.

MIT. Zero dependencies.
