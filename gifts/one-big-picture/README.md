# one-big-picture

**A huge drawing shown on one canvas, that still knows which part you're pointing at.**

A page can hold a few thousand shapes and hardly notice. At fifty thousand it's slow to load, and at a hundred thousand
it's a photograph of a page. It isn't the painting. It's that the browser keeps every shape, in case you ask about it.

A canvas keeps nothing, so it's quick, and it can't tell you a thing about what's on it.

This is the canvas with the list still behind it.

```js
const { open } = window.ForestGifts['one-big-picture'];

const town = [
  { name: 'ground', draw: [{ box: [0, 0, 400, 250], ink: '#88aa66' }] },
  { name: 'the mill', draw: [{ fill: [[[40, 40], [60, 40], [60, 55], [40, 55]]], ink: '#cc8844' }] },
];

const p = open(canvas, town);
p.look([0, 0, 400, 250]);                          // that part of the town, in the middle, as big as it'll go
canvas.onclick = (e) => p.at(...p.spot(e));        // 'the mill'
p.change('the mill', [{ disc: [50, 48, 9], ink: '#cc8844' }]);     // only there is painted over
```

Dragging is the hard part, so it cheats. While the hand's moving, say so, and it slides the picture that's already there.
When it stops, ask again and it's painted sharp:

```js
canvas.onpointermove = (e) => { if (dragging) p.look(viewFor(e), { moving: true }); };
canvas.onpointerup = () => p.look(view);
```

Not everybody can drag, so give the arrow keys the same job. Put `tabindex="0"` on the canvas and:

```js
canvas.onkeydown = (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (step) { view = [view[0] + step[0] * view[2] / 8, view[1] + step[1] * view[3] / 8, view[2], view[3]]; p.look(view); e.preventDefault(); }
};
```

A quarter of the picture past each edge is painted too, so a drag has something to show.

`snug` is for maps made of tiles. Without it you can see the paper in hairs between them.

**A canvas is silent.** Somebody who can't see it gets nothing unless your page says it another way. `p.seen(view)` gives
you the names of what's in front of them; put those somewhere they can be read and reached with a keyboard.

Got an SVG already? `paint-it-back` turns one into a list like this.

**What it won't do.** One-big-picture shows flat shapes, lines, circles and boxes; it does NOT read SVG, make the drawing, or tell a screen reader what's in it: that's your page's to do, and it hands you the names to do it with.

From a terminal: `node one-big-picture.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
