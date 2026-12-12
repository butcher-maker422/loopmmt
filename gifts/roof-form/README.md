# roof-form — the roof over an outline

Give it the cells of a building's outline, a form and a pitch, and it works out the roof: its height at every
half-cell point, exactly, and how many whole blocks each column stands above the eave. Or it says plainly why that form
can't roof that outline.

- **Hip** on any outline in one piece, courtyards included: the height is the pitch times the distance to the nearest
  wall, counted in squares (the L-infinity distance). Among the honest roofs a rectilinear outline can carry, it is the
  tallest.
- **Shed** rises away from the low side you name; **flat** is level; **gable** works on a rectangle, its ridge the long
  way unless you name it (a square needs one named).
- **Exact.** A pitch is a fraction p/q; every height is a whole number over 2q. No floats, so two machines agree on
  every slope.
- **Honest failures,** each with a sentence for the player: two parts touching at a single point, an outline that is
  two buildings, a gable on an L (its rule isn't built yet), a square gable with no ridge, and mansard and gambrel, which
  aren't worked out on the block grid yet.

```
node roof-form.js roof roof.json   # roof.json: {"v":1,"cells":[[0,0],[0,1],[1,0],[1,1]],"form":"hip","pitch":[1,1]}
node test_roof-form.js
```

The answer: `origin` (the outline's corner), `h` and `w`, `den`; `n`, (2h+1) rows of (2w+1) numerators where point
(i, j) sits i/2 rows and j/2 columns from the corner and stands n/den high (null outside); `top`; and `courses`, each
cell's roof in whole blocks, the centre's height rounded up.

In a browser: `window.ForestGifts['roof-form'] = { roof, read, canonical, SAY, VERSION, EDGE, FORMS }`.
In Node: `require("./roof-form.js")`.

**Edge.** roof-form works out the shape of a roof over one outline; it does NOT choose the form, place the roof on a
building, pick its tiles, draw it, or say which walls hold it up.

MIT. Zero dependencies.
