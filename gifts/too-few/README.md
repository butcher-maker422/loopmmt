# too-few

**How sure you can be of a middle or a share, and which group really stands apart.**

A page tells you Tuesday's your worst day. You've played three Tuesdays.

Most of the numbers we get shown about ourselves are like that. They're worked out right and they don't mean anything. This
is the sum that says which ones do.

```js
const { groups, middle, share } = require('./too-few.js');   // in a browser: window.ForestGifts['too-few']

const g = groups([['Monday', 312], ['Monday', 290], ['Tuesday', 501], /* ... */]);
g.rows;     // each day's middle, the lowest and highest it could really be, and thin: true if there's too few to go by
g.most;     // the one day that's clear of all the others, or null. It's mostly null
g.enough;   // is there anything here worth saying?
```

- `middle(numbers)` is the one in the middle, so one terrible day doesn't drag it. The low and high are counted off your own
  numbers, with nothing assumed about them. Five or fewer can't say, and it tells you so.
- `share(yes, n)` is for a yes or no. None out of four isn't never: it could be as much as half.

Show a thin row in gray, or leave it out. When `most` is null, say there's no difference you can see. People can take it,
and they'll believe you the next time.

**What it won't do.** Too-few says what your numbers can bear; it does NOT say why one group is higher, and it can't mend numbers that were gathered crooked.

From a terminal: `node too-few.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
