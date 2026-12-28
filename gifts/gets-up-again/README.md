# gets-up-again

**Do one thing to a copy of any running world, and hear what held, came back, moved for good or went.**

You've got a world that runs. You do one thing to it and watch, and something goes down a bit. Was that you?

You can't tell by looking, because it was going up and down before you got there. What you want is the same world, the same
day, with nobody touching it.

```js
const { trial } = require('./gets-up-again.js');   // in a browser: window.ForestGifts['gets-up-again']

const world = { open: (seed) => newPond(seed), copy: (S) => structuredClone(S), step: (S) => S.year(), counts: (S) => ({ fish: S.fish, reeds: S.reeds }) };

trial(world, { seed: 7, done: (S, i) => { if (i === 0) S.fish *= 0.2; } });
// { fish: { word: 'back', back: 14, least: 9, ... }, reeds: { word: 'held', ... } }
```

There are four words:

- **held:** it never left what the untouched one does anyway
- **back:** it did, and came back to stay, after `back` steps
- **elsewhere:** it settled somewhere new, at `times` what it was
- **gone:** there's none

Do a thing once with `if (i === 0)`, or leave that off and go on doing it. In the pond in its tests, taking four fish in five
one time is a bad few years. Taking half of them every year is the end of the fish.

Already have the two runs? `judge(left, hit, wide)` is the same without the running, so it'll do for a server or a shop.

**What it won't do.** Gets-up-again says what changed next to a twin nobody touched; it does NOT say why, and it can only see as far ahead as you let the two of them run.

From a terminal: `node gets-up-again.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
