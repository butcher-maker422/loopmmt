# leave-it-open

**Every way of breaking a page's program, tried against your browser tests without starting the browser again.**

Browser tests are slow because browsers are slow to start. So nobody ever asks what the tests would miss, because asking
means breaking the page a thousand ways and running everything a thousand times.

Leave the browser open. The only thing that changes from one break to the next is one script, and Playwright can hand a
page any script you like. On the app this came out of, that turned four hours into minutes.

It's two lines in the test file you've already got:

```js
const { dress, tries } = require('./leave-it-open.js');

async function openPage() {
  const context = await browser.newContext();
  await dress(context);                     // line one: does nothing unless something's being tried
  const page = await context.newPage();
  await page.goto('http://localhost:3000');
  return page;
}

const tests = [
  { name: 'the menu opens', run: async () => { const p = await openPage(); await p.click('button'); return p.isVisible('nav'); } },
];

const breaks = JSON.parse(fs.readFileSync('breaks.json', 'utf8'));
const got = await tries({ breaks, root: '.', tests, say: console.log });   // line two
console.log(got.missed);                                                  // what nobody noticed
```

`breaks-on-purpose` writes `breaks.json` for you: `node breaks-on-purpose.js app/menu.js > breaks.json`.

It asks your tests with nothing wrong first, and stops if they don't pass. A break counts as noticed when the same test
fails twice running, since once can be a busy computer. After a few it knows which test catches things and goes there
first.

A break that makes the page go round for ever is stopped by the clock, its page is shut, and the next one starts clean.

**Your file's never changed.** The browser's handed a different one.

One thing to know: every test opens its own context. If yours share one, a break can't be told from the one before.

**What it won't do.** Leave-it-open works with Playwright, and breaks one script your page loads by name; it does NOT open a browser for you, write the breaks, or change your file.

From a terminal: `two lines in your own test file: `await dress(context)` and `await tries({...})``. `node leave-it-open.js --help` prints how to use it, and exits 0. Asked anything else it says the same and exits 2: it's a part of your test file and does nothing by itself.

MIT. No dependencies.
