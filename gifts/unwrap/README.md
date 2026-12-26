# unwrap — every text a file can be read as

You search a folder for a password and find nothing. It was in base64. Or in a zip inside a zip, or in a web page that cut it in half with a bold tag, or saved by an old editor with a nought between every letter.

unwrap takes a file and gives back every reading of it that it can reach. Then you search those.

```
node unwrap.js look backup.tar.gz 'ghp_[A-Za-z0-9]{36}'
gzip > tar:notes/setup.html > tags: ghp_… (40 letters)
found in 9 readings
```

It answers one of three things, and it never mixes up the last two:

- **found**, and how it was wrapped (exit 1)
- **nothing found**, and all of it was read (exit 0)
- **not all read**: nothing found, but part of it stayed shut, and which part (exit 4)

What it opens: zip (and so .docx, .xlsx, .jar), tar, gzip; base64, hex and percent runs; UTF-16 and UTF-32; and those inside each other, three layers down unless you ask for more.
What it reads past: tags, `&amp;` and `\u0041`, soft breaks in mail, letters that draw nothing, and a word broken over two lines.
What it names and leaves shut: a locked zip, a damaged one, 7z, rar, bzip2, xz, zstd, a PDF's streams, anything openssl or age has locked, and more than it was told to open.

In a program, bring your own finder. Any function that takes a text and gives a list will do, the `scrub` Gift's among them:

```js
const { look } = require('./unwrap.js'), { scan } = require('./scrub.js');
look(bytes, (text) => scan(text).map((hit) => hit.kind));     // { answer, found: [{ by, what }], shut, readings }
```

It prints the first four letters of what it finds, and no more unless you say `--show`.

unwrap gives every reading of a file it knows how to reach, and names each part it could not open; it does NOT unlock anything, read pictures or sound, put back together a text somebody cut up on purpose, or say what any of it means.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_unwrap.js`.
