# only-here

**Which squares of a map a change touched, so you only do those over.**

One fence goes up, and the whole map draws itself again. On a small map nobody minds. On a big one, every click takes a
second.

You could go through your code and have everything that changes something say where. You'd miss one. This looks at the
last version and the new one and works out where they differ.

```js
const { touched, near } = require('./only-here.js');   // in a browser: window.ForestGifts['only-here']

const { squares, all } = touched(last, now, 64);        // a map 64 squares each way
if (all.length) drawEverything(now);                    // the hour changed, or the wind: that's on every square
else for (const [r, c] of near(squares, 64, 1)) drawSquare(now, r, c);    // and next door, for the shadows
last = now;
```

It isn't told what anything is. It knows a thing's on a square when it's written `"12,7"`, or starts `[12, 7]`, or has an
`at` or a `cell`. It knows a grid of numbers as wide as your map, or one wider, when the numbers are the corners.

- `whole: ['river']` when a change at one end means doing it all, like anything drawn as one line
- `skip: ['clock']` for what isn't drawn

Whatever it can't put on a square it names in `all`. It would sooner have you draw too much than leave something stale.

**Make a new one when you change something.** If you write over the old version, both of them say the same and it finds
nothing.

**What it won't do.** Only-here says where two versions differ; it does NOT redraw anything, and it can't see a change you made by writing over the old one.

From a terminal: `node only-here.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
