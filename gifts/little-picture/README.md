# little-picture

**A small picture of a 3D place, sun and shadows and all, with no graphics card.**

A dozen saved worlds, and a list of names nobody can tell apart. What the list wants is a picture of each.

The usual way is to start the whole 3D business up twelve times. A browser won't let you: it hands out a few graphics cards
and takes them back when you ask for more. And there's no card at all on a server, or on a second thread.

But a picture two inches wide is only a few thousand dots, and each dot is one question: looking that way, what do I hit
first, and can the sun see it?

```js
const { photo } = require('./little-picture.js');   // in a browser: window.ForestGifts['little-picture']

const p = photo(faces, { w: 160, h: 120, turn: 45, down: 50, sun: [1, 2, 0.5] });
// faces: [{ pts: [[0,0,0], [4,0,0], [4,3,0], [0,3,0]], rgb: [200, 60, 50] }, ...]   y is up

canvas.getContext('2d').putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0);
```

All of it fits, whatever size it is. Shadows are real ones, asked of every face. If a road lies on the ground, give it
`layer: 1` and it shows.

It's seen from very far off, so a near house is no bigger than a far one. In a small picture that's easier to read.

Hand it the same faces your game draws, and the picture can't show anything the place hasn't got.

**What it won't do.** Little-picture makes one still picture of flat faces; it does NOT bend light, mix see-through things, move, or write a file.

From a terminal: `node little-picture.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
