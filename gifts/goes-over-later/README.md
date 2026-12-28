# goes-over-later

**What's still only here, what to send now, and when to try again.**

Somebody's on a train. They write something down, press save, and the train goes into a tunnel.

The save has three parts, and the hard one isn't sending. It's knowing what's still only on the phone.

```js
const { outbox } = require('./goes-over-later.js');   // in a browser: window.ForestGifts['goes-over-later']
const box = outbox({ first: 30000, longest: 300000 });

keepHere(note); box.put(note.id, note.version, note.text.length);      // here first, then say so

setInterval(async () => {
  const ids = box.go(Date.now()); if (!ids.length) return;             // nothing to send, or it isn't time
  const r = await fetch('/notes', { method: 'POST', body: pack(ids) }).catch(() => null);
  box.got(Date.now(), !r ? 'away' : r.ok ? 'kept' : r.status === 404 ? 'none' : 'stuck');
}, 5000);

box.state();   // 'kept' · 'asking' · 'away' · 'stuck' · 'none'
box.owes();    // what's still only here: ask before they close the page
```

They change the note again while the first save's on its way. The answer comes back yes, and nearly every home-made version
crosses the note off. That yes was for the old one. This lets go of a thing only when what they kept is the very copy you
have.

When nobody answers it waits, then twice that, up to the longest you'll allow. When somebody answers and has no room, it
waits the longest right off. When there's nobody there to keep anything it stops asking, and still knows what's owed.

**What it won't do.** Goes-over-later keeps the list and the clock; it does NOT send anything or keep your things for you, and it can't tell that a server lost what it said it kept.

From a terminal: `node goes-over-later.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
