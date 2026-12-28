# dock-swell

**Small things that grow as the pointer comes near.**

Some things have to be small to be honest: a building on a map drawn to scale, a photo among four hundred, a point on a
crowded chart. And they have to be big before anybody can see what they are. A Mac's Dock solved that. The icon under
the pointer is big, the ones beside it are a bit bigger than usual, and the rest stay put.

`dock-swell` is the arithmetic for that, for things anywhere on a page and not only in a row.

```js
const { sizes, settle } = require('./dock-swell.js');   // in a browser: window.ForestGifts['dock-swell']

const got = sizes({ things: [[100, 80, 0.2], [130, 84, 0.2], [400, 90, 0.1]], pointer: [102, 80], held: null, near: 46, full: 5, side: 0.6 });
// got.on   -> 0                       the one he's on
// got.size -> [1, 0.39..., 0.1]       how big to draw each
```

| You give it | |
|---|---|
| `things` | `[x, y, rest]` for each. `rest` is its size when nobody's near, where 1 is full size |
| `pointer` | `[x, y]`, or null when it's away |
| `held` | with no pointer: the one that has the keyboard, or was tapped. Or null |
| `near`, `full` | how close the pointer has to be before a thing grows, and before it's all the way |
| `side` | the most a neighbor may grow, 0 to 1 |

The one he's on is the nearest inside `near`. Growth has no jump at either end, so nothing twitches at the edge.

To move smoothly, keep a `part` for each thing and step it each frame: `part = settle(part, got.part[i], 0.28)`. It
always lands. If somebody has asked their computer for less motion, use `got.part[i]` as it is.

From a terminal: `node dock-swell.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

**What it won't do.** It says how big, and never where. It doesn't draw, move neighbors out of the way, or know what a
thing looks like, so big ones can cover each other. Draw the one he's on last. And give small things a big enough place
to touch: a finger can't hover.

MIT. No dependencies.
