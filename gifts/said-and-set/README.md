# said-and-set

**Whether the things you decided ever got into the settings.**

In March you all agreed the upload limit would be 50. It's in the minutes. In June the disk fills up, and the settings file
says 200, because everybody thought somebody else had changed it.

Write each decision down once as a row: where it was said, the words, which setting it's about, and what that should be.

```js
const { judge } = require('./said-and-set.js');   // in a browser: window.ForestGifts['said-and-set']

const record = { minutes: 'Ann: the limit is 50.' };
judge({ id: 'limit', in: 'minutes', says: 'the limit is 50', at: 'web.limit', is: 50 }, record, { web: { limit: 200 } });
// { id: 'limit', is: 'not set', found: 200 }
```

It gives one of three answers. **set**: somebody said it, and it's so. **not set**: somebody said it, and the setting's
something else. **no record**: the words aren't where you said they were, even if the number's right. That last one is
worth having. It's how you find the setting everybody follows and nobody decided.

For a decision about every one of a list, add `each`: `{ at: 'shops', each: 'open', is: 9 }` checks all the shops, and
names the ones that missed it.

**What it won't do.** Said-and-set reads the decisions you list; it does NOT find ones nobody listed, or know whether a decision was any good.

From a terminal: `node said-and-set.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
