# palette-binding — what each surface of a building wears, and what that colour honestly is

A building has five surfaces to paint: wall, trim, roof, door and base. Give this gift a palette and a binding of
those surfaces to its colours, and it answers what each one wears: the colour, its address, its honest ISCC-NBS name,
and whatever the player calls it.

- **Honest names, carried.** Each colour in a palette brings its own address and its ISCC-NBS names, read once by a
  colour tool (the 267 colour names of NBS Circular 553, 1955). The gift checks every name against the 267 it carries.
- **A name is a set.** A colour on the line between two blocks is both: the gift says "vivid red or vivid purplish red",
  never one silently picked. A near-black or near-white may honestly be many.
- **The player's name sits over the honest one, never instead.** Call the wall colour "Grandma's Biscuit"; it is still a
  light yellowish brown.
- **Repainting is a new binding.** Nothing else changes.

```
node palette-binding.js paint palette.json binding.json
#   binding.json: {"v":1,"roles":{"wall":"tan","trim":"cream","roof":"brick","door":"door","base":"tan"},"called":{"tan":"Biscuit"}}
node test_palette-binding.js
```

In a browser: `window.ForestGifts['palette-binding'] = { paint, readPalette, canonical, ROLES, ISCC_NBS, VERSION, EDGE }`.
In Node: `require("./palette-binding.js")`.

**Edge.** palette-binding says which colour each surface of a building wears and what that colour honestly is; it does
NOT compute a colour's name or address (The Color does, once), choose a palette, draw anything, or touch the lattice.

MIT. Zero dependencies.
