# something-else

**Which few of a lot of things to show next, so they're unlike what somebody has seen and unlike each other.**

Two hundred maps, and room to show five. Pick at random and you'll get three that look the same, because most maps look
like most other maps. The odd ones never come up, and people decide you've only got one kind.

Say a few numbers about each: how hilly, how much water. Say what the person has looked at already. This picks the one
least like any of those, then the one least like any of those and the one it just picked, and so on.

```js
const { pick } = require('./something-else.js');   // in a browser: window.ForestGifts['something-else']

const maps = [{ hills: 1, water: 0 }, { hills: 1.1, water: 0 }, { hills: 9, water: 0.5 }, { hills: 5, water: 1 }];
pick(maps, [{ hills: 1, water: 0.1 }], 2).map((p) => maps[p.i]);
```

Every number counts the same however big it runs, so meters don't drown out per cents. If one matters more to you, give
it twice under two names.

`off` says how unlike the rest each one was. When it gets near nothing, you've shown them all there is to show.

**What it won't do.** Something-else knows only the numbers you give it; it does NOT know which ones are any good.

From a terminal: `node something-else.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
