# worn-in

**Tells you where people will wear a path across a piece of ground, given where they're going.**

Pour the sidewalk, and people cut the corner anyway. This tells you where, before you pour.

Give it the ground and the trips people make, in the order they start making them. Each one goes the quickest way. It's
quicker to walk where somebody already has, so the next one will go a little out of their way to use the path. That's all
there is to it, and it's enough to turn a dozen trips into three or four paths that branch like a tree.

```js
const { walk } = require('./worn-in.js');

const { ways, paths } = walk({ wide: 21, tall: 21, cell: 5, trips: [[0, 430], [4, 430], [8, 430], [2, 430]] });
// ways[3]: { cells: [2, ...], minutes, metres, fresh }
// paths:   [[a, b, many], ...]  every step that's been walked, and how many of the trips use it
```

Squares are numbered along each row from 0, and `cell` is how many meters across one is.

**What you can tell it about the ground:**

- `high`: how high each square is, in meters. Hills slow people down, going up and coming down.
- `hard`: how slow each square is. 1 is a lawn, 3 takes three times as long, and `null` is a wall or a pond.
- `worn`: how long a worn path takes next to fresh ground. It's 0.6 unless you say. At 1 nobody cares, and nobody shares.

**What you get:** for each trip, the squares it goes through, how many minutes, how many meters, and `fresh`, how much of it
nobody had walked before. A trip with no way through is `null`. Draw `paths` with `many` as the width and you've got a map.

**Two ways just as quick?** It picks one, and it'll be the same one every time. On dead level ground there are a lot of those, so
give it real heights if you have them.

**Order matters.** The first people cross open ground and everybody after them bends to suit. Hand it the same trips the other
way round and you'll get different paths. That's true of real ones, and it's why some old roads look so strange.

Minutes are one way, taking there and back together and halving it.

**What it won't do.** Worn-in sends everybody the quickest way, there and back; it does NOT know about shade, a view, a mean dog, or anybody who'd rather not walk on the grass.

From a terminal: `node worn-in.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
