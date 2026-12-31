# gives-it-back

**Tells a program how much to leave out when it can't keep up, and when to put it all back.**

Your computer has a slow minute, and the game drops the shadows. Then the slow minute's over, and the shadows never come back.

This gives them back. Tell it how long each picture took, and it tells you how much to leave out.

```js
const { keepUp } = require('./gives-it-back.js');

const k = keepUp({ slow: [30, 30, 45, 60], quick: 18 });

// after every picture
if (k.tell(ms)) draw.leaveOut(k.step);      // 0 is everything, 1 is a little plainer, up to 4 here
```

What a step looks like is up to you: no shadows, then no grass, then half the trees.

**`slow`** has a number for each step: how many milliseconds the usual picture has to take before that step's left out.
**`quick`** is how fast it has to be before one's put back. Keep it well under `slow`. In between, nothing changes.

**One bad picture does nothing.** It looks at 24 at a time and goes by the middle one, so up to eleven of them can be terrible.

**It learns.** Some computers can manage without the grass and can't with it, so putting the grass back just makes it slow
again. Each time that happens, it waits twice as long before trying. When a step holds, it goes back to being hopeful.

- `frames`: pictures to a look, 24.
- `wait`: good looks in a row before a step comes back, 4. `longest`: the most that grows to, 64.
- `k.tell(ms, 2)`: leave out no more than 2 steps just now, whatever the times say.
- `k.rest()`: you've just changed the scene, so forget the pictures so far and keep the step.

**It isn't only pictures.** A server with a long line can skip the thumbnails for a while, and put them back.

Have the times written down already? `at({ slow, quick, times })` says what it would have done.

**What it won't do.** Gives-it-back goes by how long things took; it does NOT know why they were slow, or whether leaving more out will help.

From a terminal: `node gives-it-back.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
