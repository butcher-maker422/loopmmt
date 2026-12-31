# better-than-luck

**Tells you whether a guess about a map, or a run of days, is any good or just got lucky.**

Say you drew a map of where the gravel is, and it hits real gravel half the time. Is that any good?

You can't tell from the half. Gravel's near more gravel, so a blob laid on a blotchy map hits a lot or misses a lot by pure
luck. The same goes for a run of rainy days. Checking it against the average fools you, and so does shuffling it.

So pick the whole guess up, blob and all, and put it down somewhere wrong. Do that hundreds of times. If hardly any of those
did as well as you, you knew something.

```js
const { luck } = require('./better-than-luck.js');

luck({ guess, truth, wide: 40 })
// { score: 0.52, usual: 0.18, best: 0.44, times: 999, asGood: 0, odds: 0.001, beats: true }
```

`guess` and `truth` are lists of 0 and 1, one for each square, a row at a time. `wide` is how many squares are in a row. For a
list of days, leave `wide` out.

**How much it matters.** We made 400 pairs of blotchy maps that had nothing to do with each other. Shuffling the squares said
the guess beat luck 91 times. Sliding said so 11 times, and one in twenty would be 20.

**Some of it nobody's looked at?** Give it `known`, 1 where somebody did. The rest counts for nothing.

**Guesses that have nothing to do with the one beside them,** like coin tosses or a list of names, can use `how: 'shuffle'`.

**Your own way of scoring?** `score: (guess, truth, known) => number`, where bigger is better.

It slides off one edge and on at the other, so the edges meet where they don't really. If your map's mostly one slope, like
dry hills falling to a wet shore, everything lines up with the slope and sliding will flatter you.

**What it won't do.** Better-than-luck says whether a guess beat luck at this; it does NOT say the guess is right, or good enough to use.

From a terminal: `node better-than-luck.js FILE.json`. One line of JSON: `score`, `usual`, `best`, `times`, `asGood`, `odds`, `beats`. Exit 0 it beat luck, 3 it didn't, 2 the file can't be used.

MIT. No dependencies.
