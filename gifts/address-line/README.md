# address-line

**Who a letter is from or going to, read out of the line a stranger wrote.**

People write `"Lee, Ann" <ann@b.example>, bo@c.example`. Split that at the commas and you've mailed somebody called
`"Lee`. This splits where the commas mean it.

It's also for the other direction. Whoever sends you a letter writes the From line, and
`"boss@yourbank.example" <x@somewhere.example>` is made to be misread. This says `x@somewhere.example`. When a line
names nobody, or more than one, it says nobody.

```js
const { envelope, senderOf } = require('./address-line.js');   // in a browser: window.ForestGifts['address-line']

envelope('"Lee, Ann" <ann@b.example>, bo@c.example, whoever');
// { to: ['ann@b.example', 'bo@c.example'], bad: ['whoever'] }

senderOf('"boss@yourbank.example" <x@somewhere.example>');      // 'x@somewhere.example'
```

`bad` is there so you can say "I couldn't read this one" before the letter goes, rather than after. No address it hands
back holds a space, a quote or a line break, so none can carry a second command to a mail server.

**What it won't do.** Address-line reads what the line says; it does NOT know whether the mailbox exists, or whether the letter really came from there.

From a terminal: `node address-line.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
