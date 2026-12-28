# no-creases

**A smooth ground made from a few heights set far apart.**

Take a height every ten steps and go straight from each to the next. You get a land made of flat pieces, with a crease
along every line where they meet. In low sun it looks like folded paper.

This goes round the bend instead. The slope never jumps, and neither does how fast the slope is changing.

```js
const { height, sheet } = require('./no-creases.js');   // in a browser: window.ForestGifts['no-creases']

const corner = (i, j) => heights[i][j];                  // or a function that makes one up for any i and j
height(corner, 10, 34, 7);                               // the ground at row 34, column 7
sheet(corner, 10, { row: 0, col: 0, rows: 100, cols: 100 });
```

A square's height comes from the sixteen corners round it and nothing else. So you can make a land a piece at a time, on
different days or in different threads, and the pieces meet.

The one thing to know: it passes near your corners, not through them. A lone corner at 36 makes a round hill 16 high. If
you want the hill to be 36, make the corner higher.

**What it won't do.** No-creases goes near the heights you give it and not through them; it does NOT keep a peak as high as you said.

From a terminal: `node no-creases.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
