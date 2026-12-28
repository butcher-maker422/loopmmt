# a-hair-off

**Small departures that keep a lot of things from looking stamped.**

Hang forty photos perfectly straight and the page looks like a form. Plant four hundred identical trees and the woods
look like wallpaper. Nobody can say what's wrong. Turn each one a little, and it stops.

`a-hair-off` says how far. It works it out from the thing's own name, so a photo hangs the same way every time you
come back, on every machine, and you don't save anything.

```js
const { hair, css, one } = require('./a-hair-off.js');   // in a browser: window.ForestGifts['a-hair-off']

const row = { turn: 1.2 };                        // at most 1.2 degrees either way
img.style.transform = css(hair(row, img.src));    // most sit nearer straight than that

one(ids, 'home');                                 // or pick the single thing on a page that gets it
```

| In a row | |
|---|---|
| `turn`, `lean` | degrees, most either way round, and most off upright |
| `shift` | how far from its spot, in your own units |
| `size` | per cent bigger or smaller |
| `shade` | steps of 255, lighter or darker, never another color |
| `few` | how many in a thousand are off at all. Leave it out for all of them |

For 3D, `set(points, foot, hair)` does all of it round a thing's own foot, which stays on the ground, and `tint` does the
color. `drift({ every: [5, 9] }, key, seconds)` is an idle that never keeps time with another one. If somebody has asked
their computer for less motion, don't call it.

**How much.** The eye is best at upright and level, so a picture frame wants about a degree and a tree can face any way.
Color, facing and motion are what hide a repeat. If a person can say what you did, it's too much.

**What it won't do.** It says how far off, and never what to leave straight. Keep it away from words, numbers, buttons
and anything somebody has to read, aim at or be judged by. And don't make a key out of a real place: people have worked
out where a Minecraft base is from how its flowers sit.

From a terminal: `node a-hair-off.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
