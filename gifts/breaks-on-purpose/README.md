# breaks-on-purpose

**Every small way to break one JavaScript program, one at a time.**

A test that passes tells you it passed. It doesn't tell you what would have made it fail, and sometimes the answer is
nothing.

So break the program on purpose. Swap one `<` for a `<=`, run the tests, put it back. If they stayed green, nobody's
looking there. This writes down every break like that, so you don't have to think them up. People are bad at thinking
them up, because the person who wrote the tests already knows where they look.

```
node breaks-on-purpose.js my-program.js > breaks.json
```

Each one comes as something to find, what to put in its place, and why:

```js
{ id: 'edge-12-1', find: 'age < 18', replace: 'age <= 18', why: 'line 12, < becomes <=' }
```

`find` is in your program exactly once, so putting it in is one line of code. `who-noticed` will do that part for you: it
takes this list and your test command, and tells you which ones got by.

There are thirteen kinds: `edge`, `same`, `logic`, `sum`, `bits`, `not`, `number`, `flag`, `always` and `never` (an `if`
that's made up its mind), `skip` (a line left out), `empty` (an answer that isn't given) and `words` (a string with
nothing in it, only if you ask, since most of those are just what you say to people).

**What gets by isn't always a hole.** Some breaks change nothing, and only you can tell which.

It reads scripts, Node files and modules. It doesn't read TypeScript or JSX.

**What it won't do.** Breaks-on-purpose writes the breaks down; it does NOT run your tests, and a break nobody notices may be one that changes nothing.

From a terminal: `node breaks-on-purpose.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
