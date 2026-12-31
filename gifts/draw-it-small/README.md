# draw-it-small

**A drawing as SVG, with every point that doesn't show left out.**

SVG is just text, which is the best thing about it, until your program writes eight megabytes of it.

Most of that is points nobody will ever see. A straight wall doesn't need four hundred of them. This drops the ones that
don't show and keeps every corner, and it promises that what's left never strays from what you gave it by more than half
of the last decimal place it writes.

```js
const { svg } = require('./draw-it-small.js');   // in a browser: window.ForestGifts['draw-it-small']

svg([
  { fill: [[[0, 0], [40, 0], [40, 25], [0, 25]]], ink: '#e8dcc0', word: 'The kitchen' },
  { line: [[0, 12], [10, 12], [20, 12], [20, 25]], ink: '#224488', wide: 2 },
  { line: [[25, 0], [25, 25]], ink: '#888888', dash: [2, 1] },
  { disc: [32, 8, 3], ink: '#cc3311' },
], { page: [0, 0, 40, 25], title: 'Downstairs' });
```

A shape can have holes: give it more than one ring, and run the inside one the other way round. `word` is read out to
somebody who can't see the picture.

Drawing thousands of short lines? Say `join: true` and the ones in the same ink go down as one, which makes the file
about a tenth the size.

`lean` is there by itself too, for a track off a GPS or anything else with too many points in it. Tell it how far off it's
allowed to be: `lean(points, 2)`.

**What it won't do.** Draw-it-small writes straight lines, flat shapes, circles and boxes; it does NOT draw curves, set type or lay anything out.

From a terminal: `node draw-it-small.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
