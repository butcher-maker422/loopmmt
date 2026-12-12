# massing-store — a building made off-site, held in its own frame

Start with a box. Add space — a wing, a bump-out, a dormer — and take space away — a porch cut-in, a courtyard — and
massing-store gives back exactly what the building fills, in its own frame, standing on flat ground at height zero.
A lot keeps a store of such buildings, each bounded and the store bounded too. Placing a building into a lot is
another tool's job; this one holds the shape.

- **Edits are intents.** `box` first, then any mix of `add` and `cut`, each a half-open box `[r0, c0, z0, r1, c1, z1]`.
  The edits land whole or the first that breaks a law is named with its index.
- **Nothing silent.** An edit that changes nothing is refused (`add-nothing`, `cut-nothing`), and so is one that leaves
  the building empty, in two pieces (`split`: a corner or a meeting at a height joins nothing), off its ground
  (`off-ground`: the lowest block must be at zero or below), or over its size (`cells-over`).
- **The answer is column runs** `[r, c, lo, hi]` in the lattice gift's order, merged so no two touch: an anchor can
  translate them into a lot's solids without reshaping them. Plus the cell count, the footprint and the height span.
- **Bounded.** A frame is at most 128 blocks a side, 32 below zero, 128 above; at most 64 edits and 65,536 cells a
  building; a store holds at most 64 buildings and 1,048,576 cells.
- **Uses** are a closed list: residence, store, office, factory, barn, civic.

```
printf '%s' '{"v":1,"id":"house","use":"residence","frame":{"side":16,"z":[-4,24]},
  "edits":[{"op":"box","box":[0,0,0,4,4,8]},{"op":"cut","box":[3,0,0,4,2,4]}]}' > house.json
node massing-store.js fold house.json      # {"cells":120,"footprint":[0,0,4,4],...,"runs":[[0,0,0,8],...],"z":[0,8]}
node massing-store.js store lot.json       # {"buildings":[...by id],"cells":...,"count":...}
node test_massing-store.js                 # the battery
```

In a browser: `window.ForestGifts['massing-store'] = { fold, store, canonical, LIMITS, VERSION, EDGE }`.
In Node: `require("./massing-store.js")`.

**Edge.** massing-store holds a building's shape in its own frame; it does NOT place it in a lot, judge what holds it
up, decide its faces, roof or features, or draw it.

MIT. Zero dependencies.
