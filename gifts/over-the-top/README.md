# over-the-top

**Tells you how high water stands behind a row of stones, how much goes through each gap, and, the other way round, how much is coming down the brook.**

There's a row of stones across the brook, and some are higher than others. How deep's the pool behind it?

```js
const { stand } = require('./over-the-top.js');

const row = [                      // from one bank to the other, in meters
  { wide: 1,   high: 0.5 },
  { wide: 0.4, high: 0.2 },        // the gap
  { wide: 1,   high: 0.45 },
];

stand({ row, flow: 30 }).level     // 0.32...  30 liters a second, and it all goes by the gap
stand({ row, flow: 400 }).level    // 0.63...  and now it's over everything
```

`high` is measured from anywhere you like, as long as it's the same place for all of them. The `level` that comes back is measured
from there too.

**Pull a stone and see.** Change its `high` and ask again. The pool drops, and `parts` says how much more goes that way.

**`parts`** is each piece: how `deep` the water is over it, its `flow` in liters a second, and its `share` of the whole.
**`streams`** is how many ways the water's going, with something dry in between.

**How much is coming down the brook?** Go the other way. Make the water go through a notch, put a ruler in just upstream, where
it's still flat, and give it `level` in place of `flow`:

```js
stand({ row: [{ wide: 0.25, high: 0 }], level: 0.12 }).flow     // 17.6...  liters a second
```

**`below`** is how high the water stands on the other side. Leave it out if it drops clear. If it's up over the sill it pushes back,
and the pool behind stands higher. For a whole brook, start at the bottom row and work up, and give each one the `level` of the
one under it.

It's good to about one part in ten. Real stones are rough, and water gets between them. That's plenty for a garden or a game.
It isn't for a dam with anybody living under it.

**What it won't do.** Over-the-top is for a brook, a garden or a game, and it's good to maybe one part in ten; it does NOT say whether a dam will hold, and nobody should build one above somebody's house with it.

From a terminal: `node over-the-top.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
