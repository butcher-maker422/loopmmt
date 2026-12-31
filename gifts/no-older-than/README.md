# no-older-than

**Tells you when a thing could have been made, from the years each part of it was around, and which parts must be older or newer than the rest.**

There's an old barn. It has cut nails, barbed wire stapled to the posts, and Phillips screws in the door. When was it built?

Tell this when each of those was around.

```js
const { when } = require('./no-older-than.js');

const barn = when({ clues: {
  'cut nails':       { from: 1800, to: 1890 },     // rough years. Look up your own
  'barbed wire':     { from: 1874 },
  'Phillips screws': { from: 1936 },
} });

barn.agree          // false: they can't all be from one day
barn.stories[0]     // 1874 to 1890, and the Phillips screws are newer
barn.stories[1]     // 1936 or later, and the cut nails are older
```

So either it went up between 1874 and 1890 and somebody's fixed the door since, or it was built after 1936 out of a bucket of old
nails. It won't pick one for you. Go and look at the door.

**A story is one way they could fit together.** `from` and `to` are the years, and an end nobody knows is `null`. `fits` is every
clue that goes with it, `older` is what must have been left over from before, and `newer` is what must have come after. The story
with the most behind it is first.

**`by` is the clue that's holding each end up,** and `without` is what the answer would be if you've got that clue wrong. If
one stamp is all that says 1911, you'll want to look hard at the stamp.

**A first year is firm and a last year is soft.** Nobody used barbed wire before there was any. People did go on using cut nails
for years after the factories switched, because there was half a keg in the shed. So give `to` some extra, and don't give `from` any.

It isn't only barns. An old photograph works: the car, the hem of the dress, the bridge that isn't there yet, which is
`{ to: 1927 }`. So does a bug: it was in Tuesday's build and not in Friday's.

**What it won't do.** No-older-than believes the years you give it; it does NOT know when anything was made, and it can't tell an old nail used late from a new nail used at once.

From a terminal: `node no-older-than.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
