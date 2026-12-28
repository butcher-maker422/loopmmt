# still-says

**Whether every quote on a page is still in the place it was quoted from.**

Your guide says the town wants a 15 inch pipe, and it quotes the town. Two years later the town wants 18. Your guide is
still up, still quoting, and wrong.

Write a quote the way you would anyway, with where it's from in brackets after it:

```
Dig it wide. "Pipes under a drive are 15 inches or more" [town-rules].
```

Then ask.

```js
const { check } = require('./still-says.js');   // in a browser: window.ForestGifts['still-says']

check(page, { 'town-rules': todaysCopy });
// [{ line: 1, quote: 'Pipes under a drive are 15 inches or more', from: 'town-rules', is: 'gone', words: 5, of: 9 }]
```

`words: 5, of: 9` means the first five words are still there, so it's the sixth that changed.

It doesn't mind line breaks, bold marks, capitals or curly quotes. It does mind numbers: 15 is never found inside 150.
Three dots in a quote stand for something you left out, and the pieces have to come in the order you gave them. Run it
whenever the page is built, and a rule that changes stops the build instead of misleading somebody.

**What it won't do.** Still-says knows the words are still there; it does NOT know whether they mean what the page says they mean.

From a terminal: `node still-says.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
