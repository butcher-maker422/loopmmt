# one-place

**A place too big to have at once, cut into pieces that are still one place.**

Everything's fine till the map gets big. Then you cut it into squares, make each square when it's wanted, and the river
stops dead at the edge of one because the next one never heard of it.

There's one law, and every seam you've ever seen in a game is somebody breaking it: **ask the whole or ask a piece, and
the answer's the same.** Work things out for the whole place and let a piece be a window onto it. Then nobody can find the
cut.

```js
const { pieces } = require('./one-place.js');   // in a browser: window.ForestGifts['one-place']

const p = pieces({ across: 3, down: 3, side: 64 });
p.of(70, 10);                                    // { k: 3, r: 6, c: 10 }
p.reach({ r: 60, c: 60, high: 10, wide: 10 });   // a house on a corner: four parts, and which part each piece has
p.join({ 0: treesThere, 4: treesInTheMiddle });  // four people's saves, on one map
p.seams(whole, (k) => ownOf(k)).wrong;           // every square where the two disagree
```

`seams` is the one to put in your tests. It asks every square along every cut both ways, and one in seven of the rest, and
says which piece, which square, and what each of them thought.

The squares don't have to be land. A sheet of numbers, a long wall of pictures or a building that covers nine tiles is the
same sum.

**What it won't do.** One-place does the counting for the cuts; it does NOT load, draw or save a piece, and it can't mend a world that was worked out a piece at a time, only show you where it breaks.

From a terminal: `node one-place.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
