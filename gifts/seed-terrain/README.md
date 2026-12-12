# seed-terrain — a lot's ground, drawn from a seed, as a window on one shared field

Give it an integer seed and a window; get back the ground's heights. Every height is a function of its own cell, so the
field has no edge: a lot is a window on it, two lots that share cells share those heights exactly, and neighbours share
a watershed by construction. The field is the shared terrain family's reference generator (value noise plus zero-sum
refinement per size step), byte for byte, so a lot cut here matches the world it was cut from.

- **Four sizes.** `--size small|medium|large|huge` picks which refinement step a field cell is.
- **Zoom.** `--zoom M` puts M blocks in each field cell and blends the cell's four corners: a smooth surface whose
  contours are terraces, passing exactly through the field at every corner. One block per cell is the field itself.
- **Steps.** `ground --units U` floors heights into whole vertical steps on an absolute datum (the sea at 0).
- **A lattice, ready.** `genesis` prints the lattice gift's create spec, so a lot is one pipe away from a world.

```
node seed-terrain.js genesis --seed 8 --size medium --zoom 8 --x0 0 --y0 0 --side 32 --units 48 \
  | node lattice.js fold | node iso-sink.js > lot.svg
node seed-terrain.js heights --seed 8 --size medium --zoom 8 --x0 32 --y0 0 --side 32   # the lot next door
node seed-terrain.js at --seed 3 --size large --x 5 --y 7
node test_seed-terrain.js
```

In a browser: `window.ForestGifts['seed-terrain'] = { field, heightAt, sampleAt, heights, ground, genesis, quantize, ... }`.
In Node: `require("./seed-terrain.js")`.

**Edge.** seed-terrain draws a lot's ground heights from a seed on the shared terrain field; it does NOT route water,
draw lakes, bedrock, cliffs or erratics, choose a scale, or turn a seed word into a seed.

MIT. Zero dependencies.
