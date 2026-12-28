# nothing-lost

**Where the nitrogen and the phosphorus in a place go, year after year, with the books kept.**

A bear stands in a river in the fall and eats salmon. It carries some up into the woods, eats the good part and leaves
the rest. The trees along that river grow faster than the ones a mile off, and part of what they're made of came from the
middle of the ocean.

You can't make up a story like that and get the sums right by hand. List the places the stuff can be and what moves it,
and this keeps the books.

```js
const { open } = require('./nothing-lost.js');   // in a browser: window.ForestGifts['nothing-lost']

const S = open({
  places: { soil: { n: 100, p: 20 }, grass: { n: 5, p: 0.5, needs: 10 } },
  moves: [
    { does: 'grows', who: 'grass', from: 'soil', fast: 4, half: { n: 20, p: 2 }, crowds: 60 },
    { does: 'goes', of: 'grass', to: 'soil', share: 0.5 },
  ],
}).run(3);
S.at.grass;          // { n, p } after three years
S.books().off;       // how far out the books are. It's nothing but rounding
```

There are five moves: something **grows**, something **eats**, something **goes** by itself (falls, rots, washes away),
something **comes** from outside, and something is **lost** for good. With a pond's breath added, it does the thing ponds do.
Too much washes in, it grows green, the green dies and rots, the rotting uses up the breath in the deep water, and then
the mud lets go of what it was holding and there's more green next year.

It refuses a world where something alive never dies and nothing eats it, because that isn't a world.

**What it won't do.** Nothing-lost moves what you put in along the ways you list; it does NOT know how fast a real plant grows, or what you left off the list.

From a terminal: `node nothing-lost.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
