# free-flight

**Where an eye goes when somebody flies: it hovers, glides, lands, walks and jumps, and it's never under the ground.**

Flying about is the same everywhere and everybody writes it again, usually with the ground forgotten and the speed tied to
how fast the machine draws. This is that, once. There's no page in it and no clock. Hand it an eye, what's held down and
how long went by, and it hands back the eye.

```js
const { start, look, step } = require('./free-flight.js');   // in a browser: window.ForestGifts['free-flight']

const world = { floor: (x, z) => 0, box: [[-100, 0, -100], [100, 60, 100]], speed: 1 };
let eye = start([0, 10, 0], 0, 0);                   // in the air, still
eye = look(eye, 0.1, 0);                             // turned a little to the right
eye = step(eye, { ahead: true }, 1 / 60, world);     // a sixtieth of a second on
```

Come down onto the ground and you're on your feet, and on your feet you walk, fall and jump. A step up to your knee is a
step. Anything higher is a wall, and you slide along it. Set `still` and there's no glide at all, for people a glide makes
ill.

It works in meters, seconds and radians. A key can be true, or a share from 0 to 1 for a stick pushed part way.

To zoom, `closer(eye, spot, by)`, where `by` is **how much of the distance is left**: 0.8 is nearer, 1 stays put and 1.25 is
farther. It isn't a step toward the spot, so nought lands on it and anything under nought goes through.

**What it won't do.** Free-flight says where an eye goes; it does NOT read a key, a mouse or a clock, draw anything, or know what it's flying over beyond how high the floor is.

From a terminal: `node free-flight.js --selftest`.

MIT. No dependencies.
