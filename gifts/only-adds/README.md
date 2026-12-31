# only-adds

**Tells you whether a new version of a list of codes only adds to the old one, so everything saved with the old one still means the same thing.**

Your game saves a hat as a number. 0's the cap, 1's the crown, 2's the sombrero. Then somebody puts the list in order.

```js
const { compare } = require('./only-adds.js');

const g = compare({
  older: ['cap', 'crown', 'sombrero'],
  newer: ['cap', 'sombrero', 'crown', 'beanie'],
});

g.safe      // false
g.moved[0]  // { at: 1, was: 'crown', to: [2], now: 'sombrero' }
g.added     // [3]
```

Everybody who had a crown has a sombrero now, and nothing said a word. Run this in your tests against the list you last shipped
and it can't happen again.

**A list or a table.** In a list it's the place that gets saved, so the place is what's checked. In a table, `{ c: 'cap' }`,
it's the code, and what order they're written in doesn't matter.

**`moved`** is still in there, somewhere else. **`changed`** has something new in its place. **`gone`** isn't anywhere.
**`added`** is new, and new never hurt anybody.

**To take one out,** leave a hole: `['cap', null, 'sombrero']`. It'll say the crown's gone, which it is, and the sombrero stays put.
Don't fill the hole later. Somebody's old save still has a 1 in it, and this will tell you so.

**`may: ['label']`** is for fields you can change whenever you like, such as what it's called on the screen.

The things can be anything JSON can hold. A thing with its fields in another order is the same thing.

**What it won't do.** Only-adds compares the two lists you give it; it does NOT look at your saves or your code, and it can't know that two things written differently mean the same.

From a terminal: `node only-adds.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
