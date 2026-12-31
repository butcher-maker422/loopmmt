# how-low-it-hangs

**Tells you how low a line hangs between two hooks, or how much line you need for it to hang as low as you want, and how hard it pulls.**

Two trees, eight meters apart, and a string of lights 8.3 meters long. How far down do they hang?

```js
const { hang } = require('./how-low-it-hangs.js');

hang({ across: 8, long: 8.3 }).dip        // 0.96...  almost a meter, from 30 centimeters too much
```

Most people guess a lot less than that. **Want it to hang half a meter?** Ask the other way:

```js
hang({ across: 8, dip: 0.5 }).long        // 8.08...  so buy that, and some to tie with
```

**`across`** is how far apart the hooks are on the level. **`rise`** is how much higher the far one is, or lower if it's under 0.
Use meters or feet, as long as it's the same for everything.

**`dip`** is the most it hangs under a straight line from hook to hook. **`low`** is the lowest spot: `at` is how far along,
and `down` is how far under the near hook. When one hook's a good deal higher, the lowest spot is the other hook.

**`points: 20`** gives you the curve in twenty pieces, `[along, up]` from the near hook, for drawing it.

**`weight: 0.2`**, what one meter of it weighs, gives you **`pull`**: how hard it pulls on the `near` hook and the `far` one, in
the same units as the weight. This is the one to look at before you try to get it straight. Halve the dip and the pull nearly
doubles, and it never gets there. That's why old fence posts lean.

It's for a line that bends freely and doesn't stretch much, with nothing hung in the middle. Wet washing isn't in it, or wind. And
it isn't for anything a person hangs from: a hammock or a zip line wants somebody who does that for a living.

**What it won't do.** How-low-it-hangs is for a line that bends freely and doesn't stretch, with nothing hung in the middle and no wind; it does NOT say whether a hook will hold, and it's not for anything a person hangs from.

From a terminal: `node how-low-it-hangs.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
