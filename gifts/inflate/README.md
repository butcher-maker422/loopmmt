# inflate — opens packed bytes

A gzip, the hidden text in a PNG, a page of a PDF, one file out of a zip: all squeezed the same way. Node opens them. A browser will too, behind a promise, or you bring in a package. This is one file with nothing under it, it runs in both, and it answers at once.

```js
const { inflate } = require('./inflate.js');
const bytes = inflate(packed);          // zlib or gzip, told apart by the first bytes. Whole, or it throws and says why
```

Some tools say *pass your own inflate function*. This is that function:

```js
parsePngText(png, { inflate });         // the ratchet-png-text Gift
parsePdfText(pdf, { inflate });       // the ratchet-pdf-text Gift
```

When you'd sooner be told than thrown at:

```js
open(packed, { most: 1000000 })         // { ok, as, out, end, how }
```

`how` is null when it's whole. Otherwise `short` (cut off, and `out` is what came before), `bad` (damaged, or not packed this way) or `big` (there's more in it than you allowed, and it stopped there). `end` is where the packed bytes stopped, so you can read what comes after.

`inflateRaw(bytes, most)` is for a stream with no head on it, as inside a zip.

```
node inflate.js page.gz > page.html
```

It checks the sum a gzip or a zlib stream carries. It ends the way zlib ends, on tens of thousands of streams that were whole, cut and damaged.

inflate opens what zlib, gzip and zip pack, and checks its sum where it carries one; it does NOT pack anything, open bzip2, xz, zstd or brotli, use a preset dictionary, or find where the packed bytes begin.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_inflate.js`.
