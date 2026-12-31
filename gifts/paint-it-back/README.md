# paint-it-back

**A flat SVG read back into a plain list of what's drawn, and painted on a canvas.**

An SVG is a fine way to keep a drawing and a slow way to move one. Ten thousand shapes in a page are ten thousand things
the browser looks after, and it looks after all of them every time somebody drags.

So don't move them. Read the drawing once, and while the hand's moving, paint it on a canvas in the same place. When
it's still, show the real one again.

```js
const { read, paint, fit } = require('./paint-it-back.js');   // in a browser: window.ForestGifts['paint-it-back']

const got = read(svg.outerHTML);                 // once
const ctx = canvas.getContext('2d');
paint(ctx, got, { at: fit(got.page, canvas.width, canvas.height) });          // the whole of it
paint(ctx, got, { at: [zoom, 0, 0, zoom, dragX, dragY], snug: true });        // or wherever they've got to
```

`at` is the canvas's own six numbers for where things go. `snug` puts a hair of color round each shape, so where two
touch you don't see the paper between them, as you do in a map made of tiles.

`read` gives you a plain list, so you can use it to find out what's in a drawing too:

```js
got.draw[0];   // { fill: [[[0, 0], [40, 0], [40, 25], [0, 25]]], ink: '#e8dcc0', word: 'The kitchen' }
```

It's the same list `draw-it-small` takes, so you can read a drawing, change something and write it out again.

**It won't pretend.** Give it a curve, a gradient or some type and it stops and says which. A picture with a piece quietly
missing is worse than no picture.

**What it won't do.** Paint-it-back reads straight lines, flat shapes, circles and boxes in plain colors; it does NOT read curves, type, gradients, stylesheets or anything turned or moved, and says so and stops when it meets one.

From a terminal: `node paint-it-back.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
