# how-grown

**How big a living thing has got, from what it had to live on each year it was growing.**

Two beeches, both forty years old. One came up in the open and one under its mother. In most games they're the same
tree. In the woods one is sixty feet tall and the other you could mistake for a sapling.

`how-grown` counts the years that counted. A year with everything a thing wanted is a year. A year short of something is
less than one, and how much less is decided by whatever was scarcest. All the water in the world won't make up for shade.

```js
const { counted } = require('./how-grown.js');   // in a browser: window.ForestGifts['how-grown']

const beech = { light: [[0, 5], [60, 100]], water: [[0, 0], [50, 100], [90, 40]] };   // [how much, % of a full year]
counted(beech, [{ n: 40, had: { light: 12, water: 50 } }]);
// { counts: 9.6, age: 40, by: { light: 30.4 }, unknown: 0, unmeasured: {} }        nine good years' growth in forty, and the shade took the rest
```

**What you didn't measure, it can't count.** Leave out the water and it goes by the light, says `unmeasured: { water: 40 }`, and
`counts` is then the most it could be. A year with nothing measured at all isn't good or bad. It goes in `unknown`. (Version 1
called that a perfect year. Somebody outside the house asked it about a tree nobody had looked at, and told us.)

Then size it with whatever you use for a tree of that kind at 9.6 years.

`window` is the age it's done growing. A bear that starved as a cub stays small, however well it eats after. Leave it out
for a tree, which goes on for as long as it lives.

**What it won't do.** How-grown works from the curves you give it; it does NOT know what a bear, a beet or a tree really needs.

From a terminal: `node how-grown.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
