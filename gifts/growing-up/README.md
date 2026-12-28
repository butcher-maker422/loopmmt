# growing-up

**How far along something is that's taking over its own jobs, one at a time, from whoever does them for it.**

A foal stands up the hour it's born. A robin comes out of the egg blind and bare. People say one is ahead of the other,
but it's simpler than that. There's a short list of jobs somebody has to do for any living thing: keep it warm, feed it,
move it, watch out for it. To begin with somebody else does them all, and one at a time it takes them over. The foal had
taken over more of them before it was born.

Write that list down and this does the rest.

```js
const { where, own } = require('./growing-up.js');   // in a browser: window.ForestGifts['growing-up']

const jobs = ['warm', 'feeds', 'goes'];
const robin = [
  { id: 'egg',    holds: { warm: 'parent', feeds: 'yolk', goes: 'parent' },   ends: { days: [12, 14] } },
  { id: 'nest',   holds: { warm: 'parent', feeds: 'parent', goes: 'parent' }, ends: { days: [13, 15] } },
  { id: 'branch', holds: { warm: 'self', feeds: 'parent', goes: 'shared' },   ends: { sign: 'flies well', waits: 14 } },
  { id: 'grown',  holds: { warm: 'self', feeds: 'self', goes: 'self' } },
];
where(robin, 30);              // on the branch, three days in, waiting
own(jobs, robin[2]);           // 1.5 of 3
```

A stage ends after so many days, or when something happens. If it's waiting for something to happen, say how long it can
wait. After that it's `lost`, and a game can do what it likes about that.

There's one law. A job once taken over isn't handed back. A list that breaks it is refused.

None of this knows it's about birds. The jobs could be "answers the phone" and "closes the till", and the parent could be
whoever's training them.

**What it won't do.** Growing-up works from the stages you write down; it does NOT know how long a robin, a child or a new hire really takes.

From a terminal: `node growing-up.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
