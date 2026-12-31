# where-to-fence

**Cuts a grid of numbers into rectangles with straight lines, each line put where it best parts one kind of ground from another.**

You've measured how wet the garden is, one number to a square, and you want three beds. Where do the edges go?

```js
const { fence } = require('./where-to-fence.js');

const garden = fence({
  grid: [
    [1, 1, 8, 9],
    [1, 2, 8, 8],
    [1, 1, 3, 3],
  ],
  pieces: 3,
});

garden.pieces[1]     // { r0: 0, c0: 2, r1: 2, c1: 4, mean: 8.25, spread: 0.43... }
garden.left          // 0.01...  nearly all of the difference is between beds now
```

The dry half, the wet corner, and the bit under it.

**It cuts the way you'd cut a field:** straight across, one line at a time, each where the two sides are least alike. Then it looks
at every piece it has and does it again, until it has as many as you asked for or there's nothing left worth parting.

**`pieces`** are rectangles. Rows `r0` up to but not including `r1`, and columns the same way. `mean` is the average in there and
`spread` is how far a square usually is from it.

**`cuts`** are the lines, in the order it made them. `{ before: 'column', at: 2, from: 0, to: 3 }` runs down in front of column 2,
from row 0 to row 3. `took` is how much of all the difference that line dealt with. When they get small you've got enough beds.

**`least`** is how thin a piece can be, in squares. Set it, or it'll fence off one wet square by itself.

A square nobody measured is `null`. It goes in with whatever it's beside and doesn't count.

It works on anything in a grid: a photograph, a table of sales by day and hour, the ground in a game. That's where it came from:
it was laying out the fields on an old farm.

**What it won't do.** Where-to-fence makes one cut at a time, the best there is just then; it does NOT look ahead, so four squares colored like a checkerboard look to it like nothing worth cutting.

From a terminal: `node where-to-fence.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
