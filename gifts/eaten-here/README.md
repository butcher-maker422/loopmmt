# eaten-here

**Where a thing that's picked up in one place gets put down, when it rides inside something that moves.**

Look along an old fence or under a telephone wire and there's a row of cherry trees nobody planted. A bird ate a cherry
somewhere else, flew about with the stone inside it, and sat on the wire.

One rule covers it: what's eaten here rides for a while and gets out there. The row of cherries, the ring of seedlings
under a roost, the salmon's ocean in the woods along a stream are all that, and where the animal went.

```js
const { ride, shadow } = require('./eaten-here.js');   // in a browser: window.ForestGifts['eaten-here']

const meals = [{ t: 0, x: 0, y: 0, what: 'cherry' }];
const went = [{ t: 0.2, x: 40, y: 0, place: 'air' }, { t: 0.6, x: 90, y: 0, place: 'wire' }];
ride(meals, went, { hours: 0.5, lets: (place) => place === 'wire' });
// one drop, on the wire at 0.6, 90 from the tree
```

Give `hours` as three numbers, the least, the usual and the most, and each seed rides a time of its own in between. There
aren't any dice, so a game plays back the same. `shadow` lists how far everything went, which is the map a botanist draws.

It works for anything carried and let go by a rule. A delivery van that empties its cage at the first depot after two
hours is the same sum.

**What it won't do.** Eaten-here follows the walk you give it; it does NOT know where an animal goes, or whether a seed comes up.

From a terminal: `node eaten-here.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
