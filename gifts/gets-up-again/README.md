# gets-up-again

**Do one thing to a copy of any running world, and hear what held, came back, moved, never settled or went.**

You've got a world that runs. You do one thing to it and watch, and something goes down a bit. Was that you?

You can't tell by looking, because it was going up and down before you got there. What you want is the same world, the same
day, with nobody touching it.

```js
const { trial } = require('./gets-up-again.js');   // in a browser: window.ForestGifts['gets-up-again']

const world = { open: (seed) => newPond(seed), copy: (S) => structuredClone(S), step: (S) => S.year(), counts: (S) => ({ fish: S.fish, reeds: S.reeds }) };

trial(world, { seed: 7, done: (S, i) => { if (i === 0) S.fish *= 0.2; } });
// { fish: { word: 'back', back: 14, times: 0.98, least: 9, ... }, reeds: { word: 'held', times: 1, ... } }
```

There are five words:

- **held:** it never left what the untouched one does anyway, but for a brush
- **back:** it did, came back after `back` steps, and stayed the last quarter at least
- **elsewhere:** it settled somewhere new
- **unsettled:** it hasn't settled. Lately it's been swinging more than the untouched one does
- **gone:** there's none at the end

`times` is in every answer. It's how much there was in the second half of the watch, beside the same years of the one nobody
touched. Read it before you read the word.

**How long a stretch you look at can change the answer.** Mice in a wood go up and down so far that four in five of them can go
missing and a five-year average still falls inside what mice do. So it doesn't stop at the length you pick. It looks again at
twice that, and twice that again, up to a quarter of the watch, and if any of them says no then it isn't `held` or `back`. If one of them
saw it leave and come home, it's `back`.
`looks` has what each length said, and `wide` is the one the word came from. If they don't agree, that's worth knowing.

**They're rules of thumb.** Each goes by a few numbers, and they're in the contract. Two woods that differed in nothing but
luck were called `held` or `back` about three times in four, and the fourth time it cried wolf. That's why the twin has to
have the same luck, and why `trial` checks that it does.

This is version 3. Version 1 was handed a thing jumping between 20 and 180 and said "settled, at exactly what it was". Version 2
said the mice had held when four in five were gone. Both times it was somebody outside the house who tried it and told us.

Do a thing once with `if (i === 0)`, or leave that off and go on doing it. In the pond in its tests, taking four fish in five
one time is a bad few years. Taking half of them every year is the end of the fish.

Already have the two runs? `judge(left, hit, wide)` is the same without the running, so it'll do for a server or a shop.

**What it won't do.** Gets-up-again says what changed next to a twin nobody touched; its words are rules of thumb with their numbers beside them, NOT proof, it does NOT say why, and it can only see as far ahead as you let the two of them run.

From a terminal: `node gets-up-again.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
