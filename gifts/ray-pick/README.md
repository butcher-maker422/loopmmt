# ray-pick

**Which square of ground a dot of the picture is looking at, from an eye anywhere.**

Somebody presses on your 3D land. Which square did they press? The usual way asks every triangle in the scene. On a grid
you only have to ask the squares the look passes over, in the order it passes them, so the first one it meets is the one
they can see.

```js
const { ray, grid } = require('./ray-pick.js');   // in a browser: window.ForestGifts['ray-pick']

const look = ray(view, x, y);                       // view: { eye, basis, focal, width, height }
grid(look, { cols: 60, rows: 60, high: (col, row) => heights[row][col] });
// { at: [col, row], spot: [x, up, z], far, side } or null when it's looking at the sky
```

A square can be level, tilted by its four corners, or a hole. `side` says whether it met the top or a wall, and which way
the wall faces. `level(look, up)` gives where a look meets a flat plane, which is what you hold on to when somebody drags
the ground about.

**What it won't do.** Ray-pick says which square of a grid a look meets; it does NOT hit arbitrary shapes, know what stands on a square, or decide what a press there does.

From a terminal: `node ray-pick.js --selftest`.

MIT. No dependencies.
