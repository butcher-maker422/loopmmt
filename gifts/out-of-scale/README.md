# out-of-scale

**Tells you what scale your things are drawn at, and which of them don't fit with the rest.**

Something in the scene looks wrong, and you can't say what.

Give this how big each thing's drawn and how big it really is. It finds the scale most of them agree on and tells you which
ones don't fit, the worst first.

```js
const { check } = require('./out-of-scale.js');

check({ things: [
  { name: 'door', drawn: 40, real: 2 },
  { name: 'man', drawn: 36, real: 1.75 },
  { name: 'car', drawn: 90, real: 4.5 },
  { name: 'tree', drawn: 200, real: 20 },
] })
// { scale: 0.0495, agree: 3, of: 4, things: [{ name: 'tree', times: 2.02, should: 403.7, fits: false }, ...] }
```

So the tree ought to be about twice as big: 404 and not 200. `drawn` can be pixels, inches or blocks, and `real` can be feet or
meters, so long as each is the same all the way down. Use the same way of measuring for both: height and height, or length and
length.

**What if they don't agree?** Then `scale` is `null`. More than half have to agree before it'll name one. `agree` tells you how
many the best bunch had.

**You already know the scale?** Give it `scale: 87` for an HO railroad, and everything's held to that.

**How close is close?** `within: 1.25` is the usual: the biggest and the smallest that agree are no more than a quarter apart.
Make it smaller to be fussier.

It isn't an average, so one enormous mistake can't pull the scale toward itself.

**What it won't do.** Out-of-scale believes the real sizes you give it, and it goes by what most things agree on; it does NOT know if the most are the ones that are wrong.

From a terminal: `node out-of-scale.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
