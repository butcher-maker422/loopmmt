# coming-by

**When somebody whose world is bigger than your map comes by, which edge they come in over, how long they stay, and where they leave.**

A bull moose keeps ten square kilometers. Your map's a farm. Put a moose on it for good and it's a pet; leave it off and
your farm isn't in Maine.

So let it come by. Say how many there are to a square kilometer and how far one roams. This works out what part of the
time there'd be one on your land, and gives you the visits: when it comes, over which edge, how long it stays, and
where it goes out. It goes on across if it can, because something crossing your land was on its way somewhere.

```js
const { at } = require('./coming-by.js');   // in a browser: window.ForestGifts['coming-by']

at({ side: 8, shut: 's', km2: 0.01, one: { range: 10, density: 0.8, together: 1 }, boost: 20, stay: 600, key: 7, visits: 3 });
// { through: true, share: 0.16, gap: 3150, visits: [{ from, until, in: { side, cell }, out: { side, cell } }, ...] }
```

At real numbers a moose would cross a hectare about eight hours in a thousand, which is true and no fun. `boost` is
there so you can have more of them on purpose, and see by how much.

It'll do for anybody who isn't from here: a peddler, a ferry, a storm of geese, a cat from two streets over.

**What it won't do.** Coming-by says when and where; it does NOT move anybody across the map, and it doesn't know what a moose is.

From a terminal: `node coming-by.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
