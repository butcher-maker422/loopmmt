# use-map — where a building's doors and windows go

Every straight run of wall on a block building is a **façade**. use-map finds them all and spaces each one's openings
along its whole length by what the building is used for: a house's front gets its windows and a door in the middle, a
store's front turns to display glass round a recessed door, a barn's front gets one great door. A bump-out gets a bay
window on a house, a display window on a store, a loading dock on a factory. Openings are placed in half-blocks across
the whole wall, not inside each 4-block tile, because an even five-bay front on three tiles always puts two openings
on the tile seams. Every opening says which palette role its frame takes (`door` or `trim`).

- **table** — the default use table: per use, what goes on the front and the other walls, ground floor and upper,
  the door, the bay, and the margin at each wall's end. Pencil numbers, from New England's vernacular buildings.
- **check-table** — judge a use table of your own (a side-hall door is one row: `door.at: "end"`).
- **map** — a folded building (massing-store's answer: only `use` and `runs` are read) and a setting
  `{"v": 1, "front": "n|e|s|w", "overrides": [...]}` to every façade and its openings, the main door, and any override
  whose wall is gone (an orphan, never dropped). An override is written on a story-cube face —
  `{"at": [row, col, story, side], "set": "blank" | {"kind", "width"}}` — so a change of use or table keeps it.

```
node use-map.js table
node use-map.js map house.json setting.json            # house.json: massing-store's fold answer
node use-map.js map house.json setting.json table.json # with your own use table
node test_use-map.js
```

In a browser: `window.ForestGifts['use-map'] = { map, table, checkTable, canonical, VERSION, EDGE }`.
In Node: `require("./use-map.js")`.

**Edge.** use-map lays a building's doors and windows along its façades by use and names each frame's palette role; it
does NOT draw a tile, choose a style, pick the front, roof a building or place a building on a lot.

MIT. Zero dependencies.
