# open-a-letter

**A raw email taken apart: who it's from, what it says, and what's in it.**

Save an email to a file and look at it. The name's in code, the words are in there twice, the picture's ten thousand letters
long, and somewhere near the top it says who sent it, or says it does.

```js
const { letter } = require('./open-a-letter.js');   // in a browser: window.ForestGifts['open-a-letter']

const l = letter(raw);      // text, or the bytes as they came
l.from;       // [{ name: 'Zoë Lee', address: 'zoe@example.org' }]
l.subject;    // as a person reads it
l.text;       // the words            l.html;   // its web page, if it has one
l.files;      // [{ name: 'bill.pdf', type: 'application/pdf', bytes }]
l.shut;       // anything it couldn't read, named
```

**A name is only ever a name.** One old trick is to send from `x@bad.example` with a name that spells out
`<boss@bank.example>` in code. Read the code first and cut the line up after, and your reader shows the boss. This cuts
first.

**Show the address, not only the name.** Anybody can write any name.

**Clean the page before you show it.** `l.html` is what a stranger sent, just as they sent it, and it can hold anything a web
page can.

Letters come in with lines ended two ways, parts inside parts, names in numbered pieces, and the end missing. It reads those.
What it can't, it says.

**What it won't do.** Open-a-letter reads what the letter says about itself; it does NOT say whether that's true, doesn't unlock a signed or sealed one, and hands over its web page as it came, so clean that before you show it.

From a terminal: `node open-a-letter.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
