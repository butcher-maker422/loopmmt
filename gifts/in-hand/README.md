# in-hand

**Whether a press was a click or the start of a carry, and what the hand does with a thing from then on.**

A finger comes down on a chair. Did somebody click the chair, or are they about to move it? You can't tell yet, and
every page that guesses gets it wrong for somebody. This waits: it's a click until the finger has gone six pixels from
where it came down, and after that it's a carry, even if they bring it back.

```js
const { step, settle } = require('./in-hand.js');   // in a browser: window.ForestGifts['in-hand']

let hand = null;
function on(event) {                                  // {type: 'down' | 'move' | 'up' | 'off' | 'turn', id, x, y, thing}
  const got = step(hand, event); hand = got.state;
  if (got.did === 'tap') open(event);                 // a click after all
  if (got.did === 'drop') setDown(event);
  if (got.did === 'home') putBack();                  // the pointer was lost, or they pressed Escape
}
```

Tell it `off` when the browser takes the pointer away, and nobody ends up with a chair stuck to the mouse.

`settle` is for boards with squares. A hand is never quite still, and on the line between two squares a plain rounding
jumps back and forth. This holds the square it's in until the hand has clearly left it.

**What it won't do.** In-hand knows where the hand is; it does NOT draw the thing, and it never decides whether it may be set down there.

From a terminal: `node in-hand.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
