# look-from

**Where anything in a 3D world falls in the picture, from an eye you put anywhere.**

Everything that draws in three directions starts with the same sum: I'm standing here, facing this way, so where on the
screen does that corner go?

```js
const { camera } = require('./look-from.js');   // in a browser: window.ForestGifts['look-from']

const c = camera({ eye: [0, 2, 12], target: [0, 2, 0], fov: 60, width: 800, height: 600 });
c.point([3, 0, 0]);                  // [x, y, how far off], or null if it's behind you
c.line([0, 0, 50], [0, 0, -50]);     // a road that starts behind you, cut to what you can see
c.shape(wall);                       // the corners of what's in sight, ready for a polygon
c.matrix();                          // the same view, for a graphics card (say `far` too)
```

The dividing is easy and everybody gets it right. What they get wrong is what's behind the eye. Divide by a distance that's
less than nothing and the far end of the road comes out in the sky, upside down. This cuts lines and shapes off in the world,
before anything's divided.

In place of `target` you can say `yaw` and `pitch`, in radians. Straight up and straight down are fine.

It doesn't know what's in front of what. Draw the farthest first, or hand it to something that keeps count.

**What it won't do.** Look-from says where things fall and cuts off what's out of sight; it does NOT draw, sort what's in front, or move the eye.

From a terminal: `node look-from.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
