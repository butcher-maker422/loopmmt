# style-check — does a style pack load, and does it cover this building?

A style pack is three things: the tiles a building is made of, the palette it is painted from, and which colour each
of its five surfaces (wall, trim, roof, door, base) wears. This gift says whether a pack loads. A pack that breaks any
law does not load, and the first broken law is named with its place.

- **One verdict over three parts, in order.** The tiles first, then the five roles, then the palette, then each role
  bound to a colour of the palette.
- **The tiles keep the lookup's laws.** A tile is named for one of the 20 corner classes that need one (empty air and
  solid inside need none), under one of six uses: barn, civic, factory, office, residence, store.
- **The palette keeps the paint's laws.** Each colour brings its own address and its honest ISCC-NBS names (the 267
  colour names of NBS Circular 553, 1955), read once by a colour tool; the same palette file feeds both gifts.
- **Coverage by use.** Hand it a building too, and it says whether the pack has a tile for every corner class the
  building meets under the building's own use, naming each missing class with the first corner that meets it.

```
node style-check.js load pack.json
node style-check.js check pack.json building.json   # exit 1 when a class has no tile
#   pack.json: {"v":1,"style":"cape","tiles":{"residence":{"1":"corner","2":"edge","5":"face"}},
#               "palette":{"v":1,"colors":[...]},"roles":{"wall":"tan","trim":"cream","roof":"brick","door":"door","base":"tan"}}
node test_style-check.js
```

In a browser: `window.ForestGifts['style-check'] = { load, check, canonical, ROLES, USES, CLASS_OF, ISCC_NBS, VERSION, EDGE }`.
In Node: `require("./style-check.js")`.

**Edge.** style-check says whether a style pack loads and covers a building; it does NOT draw a tile, choose a style or
a palette, name a colour (The Color does, once), place a building or touch the lattice.

MIT. Zero dependencies.
