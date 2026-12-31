# on-notice

**What's ready to be let go for good, what's still waiting, and what came off the list.**

You're clearing out. There's a box in the back marked OLD and nobody's sure about it. So you put a note on the box: *going
out on the thirtieth, say something if it's yours.* You wait. Then you ask somebody else to look before it goes.

That's all this is, for things a computer throws away.

```js
const { at } = require('./on-notice.js');   // in a browser: window.ForestGifts['on-notice']

at({ today: '2027-01-30', wait: 30,
  asked: [{ id: 'old-menu', print: 'a1', by: 'Ann', since: '2026-12-31', back: 'the attic' }],
  now: { 'old-menu': { print: 'a1' } },
  signed: { by: 'Bo', list: [{ id: 'old-menu', print: 'a1', back: 'the attic' }] } }).go;
// [ 'old-menu' ]
```

Each thing is **waiting**, with the day it's done; **ready**; or **off**, because it's gone, it changed, or somebody's using
it. `ready` is the list to show whoever signs.

`print` is a fingerprint of the exact thing: a checksum, a version, a weight. If it doesn't match on the day, what's there
isn't what somebody read.

`since` is the day *somebody else* wrote it down: the server, the till, the main copy. Ann can put any date she likes on her
own note. Leave it `null` until somebody else has it, and the wait hasn't begun.

`back` is where a copy is, or `null` if there isn't one. It's part of what gets signed. Nobody should find out afterwards that
it couldn't be undone.

The one who asked can't be the one who signs. And if one thing on a signed list has moved, none of it goes, and `which` names
the one that moved. Sign for part of the list and only that part goes.

**What it won't do.** On-notice says what may go; it does NOT delete anything, and it can't tell whether a date, a fingerprint or a name you give it is true.

From a terminal: `node on-notice.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
