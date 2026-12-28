# good-year

**How many there are of everything, year after year, from who eats what and how much each weighs.**

Some falls you can't walk under the oaks for the acorns. The next summer there are mice in the walls, and the summer after
that you hear owls. Then a fall with nothing, and it all goes quiet.

You could write that down as a list of good years. Or you could let it happen. This has five small rules in it and none of
them says boom or bust:

1. Everybody lives at the pace its weight sets. A mouse's life is quick and a bear's is slow.
2. It eats what it can find, up to full.
3. Full, there are more of it next year. Empty, there are fewer.
4. A tree saves up, and when it's saved enough it spends, on flowers and then on nuts. Flowers come to little unless
   other trees are spending too.
5. Some hold ground, and when it's all held a good year is no use to a young one.

```js
const { open } = require('./good-year.js');   // in a browser: window.ForestGifts['good-year']

const wood = { things: {
  acorns: { nuts: { trees: 40, needs: 3, cost: 4, shy: 1.5, weather: 0.3, frost: 0.05 }, heaviest: 400, falls: 270, rots: 1.5, scarce: 20 },
  mouse:  { weighs: 20,  eats: { acorns: 1 }, scarce: 0.5 },
  owl:    { weighs: 700, eats: { mouse: 1 }, scarce: 0.02, other: 0.002 },
} };
const W = open(wood, { seed: 4 });
W.year();        // { year: 1, nuts: { acorns: ... }, of: { mouse: ... }, full: { owl: ... } }
```

One seed gives one history, so a game plays back the same. `W.save()` hands you everything it knows, and `open` with
`from` goes on from there. `view` gives a plainer answer for a page: was it a good fall, and are there hardly any mice, a
few, or mice everywhere.

The numbers in it are rough on purpose. The trees go by Isagi and others (1997) and Satake and Iwasa (2000), who worked
out how saving up makes a wood flower together.

**What it won't do.** Good-year gives a wood that has good years and bad ones; it does NOT say what will happen in yours.

From a terminal: `node good-year.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
