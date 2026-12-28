# smooth-ride

**The line nearest a bumpy one that never bends or climbs faster than you'll allow.**

Walk up a hill and you hardly notice the bumps. Drive up it at forty and you notice.

A road isn't laid on the ground. It's laid as near the ground as the ride allows: a little dug out here, a little piled up
there. This works out that line.

```js
const { ride } = require('./smooth-ride.js');   // in a browser: window.ForestGifts['smooth-ride']

const heights = [12.0, 12.4, 13.9, 13.1, 14.6];              // the ground, a step at a time
const r = ride(heights, { bend: 0.1, climb: 0.12 });          // with steps of a meter, no steeper than 12 in 100
r.line;       // how high the road is at each step
r.cut;        // the deepest you'll dig          r.fill;  // the highest you'll pile
r.holds;      // false when no line can do it: the whole way's too steep, and it wants to go round
```

`bend` is the one you feel. It's how much the climb may change from one step to the next. Small is a freeway, big is a farm
track, and a footpath hardly cares.

It never does more than it has to. If the ground will do, you get the ground back.

It doesn't have to be a road. A camera that follows a hill, a cable over a field and a calm line through a jumpy chart are the
same sum.

**What it won't do.** Smooth-ride draws one line along one way; it does NOT choose the way, know what your ground's made of, or say what's safe for a real road.

From a terminal: `node smooth-ride.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
