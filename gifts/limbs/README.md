# limbs

**Grows one limb into many finer ones, each as thick as it ought to be.**

Draw one line for a branch and it looks like a stick. Stretch it and it's a bigger stick. What makes a branch look grown is that it
forks, and the forks fork, and each is as thick as it ought to be.

How thick is that? Leonardo da Vinci worked it out for painters: cut a tree at any height, and all the limbs you cut through
are together as big as the trunk. People have measured it since, and he was close.

```js
const { limbs } = require('./limbs.js');

const { pieces } = limbs({ from: [0, 6, 0], way: [3, 1, 0], thick: 0.2 });
// 41 pieces: { a: [x, y, z], b: [x, y, z], thick: [at a, at b], order: 0, 1 or 2, of: the piece it grew from }
```

`way` is which way the limb goes, and it's as long as the limb is. `y` is up. Draw each piece however you like: a line, a
long thin box, a stroke on a page.

**An oak's limb** goes out and then up: `lift: 0.12, loose: 0.7`.

**A hemlock's** lies flat, with a lot of little ones left and right: `flat: true, sides: 7, share: 0.12, lift: -0.03`.

**A river** is the same thing on the ground: `flat: true, power: 3`, and big numbers. So are the veins in a leaf.

**No two alike?** `loose` is how much they differ, from 0 to 1, and `seed` is which one you get. The same seed is always the
same limb.

**Nothing sticks out past the end.** However it forks, no twig gets farther from the start than the limb you gave it is long.
So if your tree's drawn as a big round shape, the limbs will stay in it.

**Too many?** `least` stops it forking when it's that thin, and `most` stops it altogether, big ones first.

**What it won't do.** Limbs says where every finer limb goes and how thick it is; it does NOT draw them, and it doesn't know any real kind of tree.

**What it won't do.** Limbs says where every finer limb goes and how thick it is; it does NOT draw them, and it doesn't know any real kind of tree.

From a terminal: `node limbs.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
