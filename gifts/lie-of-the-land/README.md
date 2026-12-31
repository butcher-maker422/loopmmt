# lie-of-the-land

**What a piece of ground is like, in nine numbers, and how far yours is from the real thing.**

You can tell made-up hills from real ones. You can't always say how. "Make it more natural" is no help to anybody, least
of all a program.

So measure it. Nine numbers for any square grid of heights:

| | |
|---|---|
| `steep` | how much it climbs, in a hundred |
| `high` | from the lowest to the highest |
| `near`, `far` | how rough it is up close, and from further off: 1 is a slide, 0.5 is rough, 0 is gravel |
| `sheer` | the steepest steps in it |
| `hollow` | how much would hold a puddle after rain, in a hundred |
| `bend` | how much the slope keeps changing |
| `seams` | how much harder the sharpest straight line in it bends than the middling one |
| `square` | whether it changes more along the squares than across them. Real ground says 1 |

The last two catch the usual tricks. Land made by joining up points on a grid has creases in dead straight lines, and
`seams` jumps from about 2 to 20.

```js
const { read, beside } = require('./lie-of-the-land.js');   // in a browser: window.ForestGifts['lie-of-the-land']

read(heights);                      // { steep: 12.1, high: 8.4, near: 0.83, ... }
beside(myLands, realLands);         // worst first
// [{ what: 'hollow', ours: 9.2, real: 0.7, apart: 1, self: 0.2 }, ...]
```

`apart` runs from 0, the same, to 1, nothing in common. `self` is how far the real ground is from itself, one half of it
against the other. If `apart` is no bigger than `self`, you're done with that one: real ground can't tell itself apart
any better.

Real heights are free. Most countries have flown over themselves with a laser and put the numbers up for anybody. Say
how far apart they are with `step`.

A place needs 24 squares a side, and give it several of each. One hill isn't what hills are like.

**No number here says it's good to look at.** You still have to look.

**What it won't do.** Lie-of-the-land measures a square grid of heights; it does NOT make land, fetch real land for you, or know whether yours is good to look at.

From a terminal: `node lie-of-the-land.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
