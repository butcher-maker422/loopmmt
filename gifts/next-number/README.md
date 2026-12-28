# next-number

**The next number a person could find in a sudoku as it stands, and only the steps they'd need to find it.**

You're stuck, you ask for a hint, and the app puts a 7 in a square. That isn't a hint. You still don't know how anybody
could have known.

This looks at the board you've got and finds the easiest number a person could get next. Then it tells you in stages, so
you can stop reading as soon as you see it:

```js
const { teach, tell } = require('./next-number.js');   // in a browser: window.ForestGifts['next-number']

tell(teach(board));       // board: 81 numbers, 0 for an empty square
// "One square in box 5 has only one number left that fits it."
// "It's this square. Go through 1 to 9 and see what's left."
// "It's a 5, in row 5, column 5. Every other number is ruled out for that square."
```

Each line also carries `light`, the squares to light up on the board.

It knows five kinds of step, from *only one number left* up to the *X-wing*. When it had to rule something out first, it
goes back over its own steps and drops every one the answer doesn't need, so you're never walked through something
that turns out not to matter.

`grade(board)` plays the puzzle to the end and says which kinds it needed. The hardest one is how hard the puzzle is.

It never looks at the answer. If one of the numbers already on the board is wrong, it'll reason from it as you would, so
check for that first.

**What it won't do.** Next-number knows five kinds of step, which is enough for most puzzles in a newspaper and not the cruel ones; it does NOT guess, and it does NOT know if a number you put in is wrong.

From a terminal: `node next-number.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
