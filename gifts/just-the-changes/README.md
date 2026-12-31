# just-the-changes

**A big picture drawn whole as text every time, and only the parts that came out different put on the page.**

The easy way to draw a board is to draw the board. One function, the whole thing, start to finish, as a string:

```js
box.innerHTML = drawEverything(game);
```

It can't get out of step, because there's nothing to be out of step with. Then the board gets big, somebody puts up one
shed, and the browser throws away ten thousand squares and makes them again.

You could keep track of what changed. Then you'd have two things to get right and one of them would be wrong by Friday.
Keep your one function:

```js
const { open } = window.ForestGifts['just-the-changes'];

const picture = open(box);
picture.show(drawEverything(game));      // the first time, all of it
picture.show(drawEverything(game));      // after that, only what came out different
// { whole: false, made: ['4,7'] }
```

All it needs is for each square to be a group with a name on it: `<g data-cell="4,7">...</g>`, side by side, with no
groups inside them. What's under them and what's over them can be anything.

If your page does something to a square after it's drawn, say what, and how:

```js
const picture = open(box, { dress(el, name, say) { if (say) el.classList.add(say); } });
picture.show(text, { '4,7': 'chosen' });
```

A square whose word is new is made again, clean, and dressed. Anything else that got hung on the picture is gone the next
time you show it, exactly as if you'd drawn it all. That's the promise: **the page always comes out the way drawing the
whole thing would have left it.** Its tests make a thousand changes and check that a thousand times.

When more than four in ten are different it puts up the whole picture, since that's quicker.

**What it won't do.** Just-the-changes works on SVG made of groups that each carry a name, side by side; it does NOT draw anything, and if groups come, go or change places it puts the whole picture up again.

From a terminal: `node just-the-changes.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
