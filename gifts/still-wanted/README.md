# still-wanted

**Whether the answer that just came is still the one they're waiting for.**

Somebody opens a letter on a slow line. Nothing comes, so they go back to the list. Four seconds later the letter lands on
top of it.

Nothing broke. The page asked, the answer came, and the page showed it. Nobody had told it they'd moved on.

```js
const { place } = require('./still-wanted.js');   // in a browser: window.ForestGifts['still-wanted']
const pane = place();                             // one for each place answers are shown in

async function open(id) {
  const wanted = pane.ask();
  pane_says('Reading…');
  const letter = await get(id);
  if (wanted()) show(letter);                     // late, and it's quietly dropped
}
function list() { pane.leave(); showList(); }
```

With promises, `pane.bring(get(id), show, sorry)` is all of that in one. A failure that comes late is dropped too, which is
the half most home-made versions forget: a page you left says it's broken in the one you're on.

If it's hard to catch every way of leaving, hand it a question instead: `pane.ask(() => pane_el.contains(waiting_line))`. When
the answer comes it looks whether there's still somewhere to put it.

**What it won't do.** Still-wanted says whether an answer is still wanted; it does NOT stop the asking, so a late answer still costs what it costs, and a change you asked a server to make is made whether or not anybody's looking.

From a terminal: `node still-wanted.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
