# what-a-site-leaves-behind

**Which files a website's pages ask for, which ones nobody asks for, and which are asked for and aren't there.**

Ours sent out hundreds of files nobody asked for. Tests, notes, an old copy of a script, each at a public address, each
something a stranger could open. Nobody had put them there on purpose. Nobody ever does.

The other half is harder to see, and it matters more. A button asked for a script that wasn't in the folder, and it had said
"unavailable right now" for four months.

```js
const { at } = require('./what-a-site-leaves-behind.js');   // in a browser: window.ForestGifts['what-a-site-leaves-behind']

const { goes, left, missing } = at({ files });   // files: { 'index.html': its words, 'cat.png': null, ... }
```

It starts at your pages and follows every file name written in a page, script, stylesheet or drawing, and then every
name in those. What it never reaches is `left`. What a page asks for that isn't in the folder is `missing`, with the
name of the file that asked.

Some things have to go out though nobody asks for them, a font's license for one. Put those in `keep` with the reason. If
a page starts asking for one later, it turns up in `stale`, so your reasons don't outlive what they were about.

It leans toward sending too much. A name written with its folder left off counts for every file that ends that way. What
it can't see is a name your script puts together out of pieces, so open the site and click about before you delete
anything.

**What it won't do.** What-a-site-leaves-behind reads names written out in the files; it does NOT see one your script puts together from pieces, so look before you delete.

From a terminal: `node what-a-site-leaves-behind.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
