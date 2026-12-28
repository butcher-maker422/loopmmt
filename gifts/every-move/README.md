# every-move

**Two copies of the same history, from two devices, made one with nothing played ever lost.**

You play a while on your phone. You sit down at the computer and play a while there. Then the two of them meet, and most
programs keep whichever one was saved last and drop the other without a word.

This keeps a game as the list of what you did, in order, and folds two lists into one.

```js
const { merge, stand, replay } = require('./every-move.js');   // in a browser: window.ForestGifts['every-move']

const phone = [{ id: 'g1', at: 1000, acts: [[0, 'up'], [900, 'left']] }];
const desk  = [{ id: 'g1', at: 1000, acts: [[0, 'up'], [900, 'left'], [400, 'down']] }];
merge(phone, desk);            // one game, three moves
```

- **One carries on from the other:** the longer one is kept.
- **They went different ways:** both are kept. The second gets a name made from its own moves, so every device calls it the
  same thing without asking.
- **You threw it out:** it stays out. Its name is kept, because a game that's only missing comes back from the next device.

It doesn't matter which device folds first, or how many times. The answer's the same.

An undo is written down like any other move. `stand(acts)` says what still counts, and `replay(play, start, step)` plays it
back to now, or to any moment with `{ upto: 12 }`. A history and an undo come with it.

Some things get written down that aren't playing, like putting the game away. Say which with `{ idle: ['away'] }`, and
putting it down here and picking it up there is one game and not two.

**What it won't do.** Every-move decides which history is whole; it does NOT send, store or date anything, and when a game really went two ways it keeps both and won't pick for you.

From a terminal: `node every-move.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
