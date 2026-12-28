# ditch-pipe

**How much land drains down a road's ditch past each point, and what size of pipe a driveway over it wants.**

There's a ditch along the road for a reason. When it rains hard, everything uphill comes down it. Put a driveway across
without a pipe and you've built a dam, and the next storm takes your gravel down the road.

How big a pipe depends on how much land drains to that spot. A lot of towns have a rule for it, and a common shape is so many
inches to begin with and one more for each acre, never smaller than some least size, rounded up to a pipe you can buy.

```js
const { comes, pipe } = require('./ditch-pipe.js');   // in a browser: window.ForestGifts['ditch-pipe']

const town = { none_under: 0.5, least: 15, inches: 12, sold: [12, 15, 18, 24] };
const acres = comes([9, 8, 7, 6], [4, 0], 0.5);        // four acres above the high end: [4, 4, 4, 4]
pipe(town, acres[2]);                                  // 18
```

Water only goes down. It comes in where the road runs down toward you, and stops where the road climbs by more than a
ditch can be dug through, which is `level`. Where two hills meet in a dip, both of them count, and that's the spot that
washes out.

If you're putting in a real one, ask the town. They have a form for it, and the person who answers knows that ditch.

**What it won't do.** Ditch-pipe uses your town's rule of thumb on the heights you give it; it does NOT stand in for the road commissioner, who has the last word on a real one.

From a terminal: `node ditch-pipe.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
