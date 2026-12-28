# where-it-ran

**Your ground after a brook has run across it for a thousand years.**

Draw a blue line down a hill and it looks painted on, because the hill doesn't know it's there.

Water digs. Give it long enough and there's a bed, and banks that come up from it at whatever slope the dirt will hold, and
a strip of low land beside it that goes under every spring. If there was a rim in the way, it's cut a notch in it.

```js
const { dig } = require('./where-it-ran.js');   // in a browser: window.ForestGifts['where-it-ran']

const d = dig(ground, [[0, 5, 1], [1, 5, 2], [2, 6, 12] /* downstream */], {
  kinds: [[0, 2, 0], [10, 5, 1]],     // a trickle cuts 2 deep; from 10 up it cuts 5, with a square of low land each side
  rim: 3,                             // it'll cut through a rise of 3. A higher one holds a pond
  bank: 2,                            // no steeper than 2 up for 1 along
  flood: 2,                           // spring water comes up 2
});
d.ground;    // the same hill, after
d.bed;       // where the brook lies
d.flood;     // where not to build
```

It only takes away. No square comes out higher than it went in, so whatever you've put on the hill can only find itself on a
bank.

Heights are whole numbers, in any unit you like: a tenth of a meter works well. The same hill and the same brook give the
same valley every time.

**What it won't do.** Where-it-ran cuts a bed along a way you give it; it does NOT find where water goes, move the brook, or build anything up.

From a terminal: `node where-it-ran.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
