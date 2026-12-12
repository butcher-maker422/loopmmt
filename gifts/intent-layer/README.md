# intent-layer — what a player has drawn but not built

A lot holds two things: what is there (the lattice, which every rule of the world reads) and what the player means to
put there. This gift keeps the second: building outlines and district paint, in their own layer, edited as one act, and
never handed to any rule.

- **Outlines** are block boxes — the envelope of a house not built yet. Give each an id; they may overlap; erasing one
  never touches a block.
- **Paint** is the player's own names for parts of the lot ("homes", "mill-row"), laid on block columns and stored as row
  runs. The latest paint wins; unpaint clears; painting over the middle of a run splits it, and painting it back joins it.
- **Progress is computed, never stored.** Give it the lot's lattice and it counts, for each outline, its blocks and how
  many of them are built (solid blocks of any owner; ground doesn't count).
- **Bounded.** 256 outlines, each at most 256 blocks a side; 32 names; 65,536 runs; 4,096 edits an act. Every refusal
  is named with the edit it stopped at, and a refused act changes nothing.

```
node intent-layer.js create 64 > plan.json
node intent-layer.js apply plan.json edits.json > plan2.json   # edits: [{"op":"outline","id":"house","box":[2,2,0,6,8,8]},
                                                               #         {"op":"paint","label":"homes","rect":[0,0,10,10]}]
node intent-layer.js progress plan2.json lot.json              # each outline's blocks and how many are built
node intent-layer.js census plan2.json                         # each name's painted columns
node test_intent-layer.js
```

In a browser: `window.ForestGifts['intent-layer'] = { create, read, apply, progress, census, canonical, VERSION, EDGE }`.
In Node: `require("./intent-layer.js")`.

**Edge.** intent-layer keeps what a player has drawn but not built; it does NOT build, delete or move a block, read or
write the lattice's state, judge zoning, or tell any rule of the world what was drawn.

MIT. Zero dependencies.
