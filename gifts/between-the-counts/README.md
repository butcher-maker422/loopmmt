# between-the-counts

**Gives you a number for a year nobody counted, and says whether it was counted, is in between two counts, or is past the end of what anybody knows.**

Maine counted its sheep every ten years. How many were there in 1843?

```js
const { fill } = require('./between-the-counts.js');

const counts = [[1840, 649264], [1850, 451577], [1860, 452472], [1870, 434666], [1880, 565918]];

fill({ counts, at: [1843] }).at[0]
// { at: 1843, much: 589957.9, how: 'between', off: 3, from: [1840, 1850] }
```

About 590,000, and nobody counted them.

**`how` is the part to keep.** `counted` is what somebody wrote down. `between` is a guess, on a straight line from one count to
the next. `before` and `after` are past what anybody knows, and there `much` is `null`, since the line could go anywhere.
`off` is how far away the nearest count is. When you put the number on a page, put that beside it.

**When were there half a million?**

```js
fill({ counts, reach: 500000 }).when      // [[1847.5..., 1847.5...], [1874.9..., 1874.9...]]
```

Twice: once on the way down, and once coming back up. Each is `[from, to]`, and they're the same unless it stayed there a while.
If it never was, the list's empty.

It works on anything with gaps: a child against the door frame, a tank that's read on Mondays, prices from three old catalogs.

A straight line won't show a boom that came and went between two counts. Nothing would, if nobody was counting.

**What it won't do.** Between-the-counts draws straight lines between the counts you give it; it does NOT know about a boom and a bust that came and went between two of them, and it never guesses past the first or the last.

From a terminal: `node between-the-counts.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
