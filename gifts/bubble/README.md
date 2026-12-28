# bubble

**What to have ready round whoever's looking, on a world too big to have all of.**

You can't load the whole world. So you load what's round the player, and then you get the three things everybody gets:
tiles that pop in like a checkerboard, a stutter every time somebody stands on a line, and a page that eats memory until
it falls over.

This does the bookkeeping. You say where they are; it says what to make, nearest first. You hand it each piece as it's
ready; it says what may go up.

```js
const { bubble } = require('./bubble.js');   // in a browser: window.ForestGifts.bubble

const b = bubble({ size: 200, reach: 3, wants: (ring) => (ring < 1 ? 2 : ring < 2 ? 1 : 0), keep: 90 });

const place = b.over(player.x, player.y);                       // null until they've really moved on
if (place) for (const [i, j, level] of b.list(place)) order(i, j, level);

function arrived(i, j, level, piece) { b.give(i, j, level, piece); }
if (b.has(...b.asked)) b.move(b.asked);                          // when what's there will do

const { put, drop } = b.picture();                               // only what changed
```

Four rules hold whatever you do. A ring gets better only when all of it can, and every ring inside it has. What's up
stays up till the thing replacing it is here. The picture doesn't move until you say so. The farthest is let go first,
and never anything in the picture or round the place they're heading for.

It doesn't know what a piece is. It's run woods seen from the air, and it'd run a wall of photos.

**What it won't do.** Bubble says what to make next and what may be shown; it does NOT make or draw anything, and it never guesses where they'll go.

From a terminal: `node bubble.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
