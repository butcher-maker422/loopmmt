# used-to-it

**Whether something is still worth jumping at, after everything like it that came before.**

The first car on a new road and the deer are gone. By the hundredth they don't look up. But a chainsaw still clears the
field every time, and if the road's shut for a month they're back to jumping at cars.

`used-to-it` does that. Tell it how strong each thing was and when, and it says how likely it is to be worth acting on
now: a number out of a thousand.

```js
const { hear } = require('./used-to-it.js');   // in a browser: window.ForestGifts['used-to-it']

const deer = { line: 60, span: 20, fades: 10 };   // jumps at 60 dB about four times in ten · 20 dB is a lot louder · forgets in about 10 minutes
let r = hear(null, [0, 55], deer);                // r.act is 261
r = hear(r.past, [1, 55], deer);                  // r.act is 219
```

Draw a number from 0 to 999, and if it's under `act`, the deer goes. Keep `r.past` and hand it back next time. It's never
more than eight things.

It isn't only for animals. An alert that goes off all night at the same strength is one people stop hearing. This tells
you which ones they've stopped hearing.

The rule is Samuel Gershman's, from *Habituation as optimal filtering* (iScience, 2024): everything lately is evidence of
how much a thing matters, newer evidence counts for more, and the answer is how sure that leaves you.

**What it won't do.** Used-to-it knows how strong a thing was and when; it does NOT know whether it was dangerous.

From a terminal: `node used-to-it.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
