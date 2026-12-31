# takes-after

**Tells you every way two parents' young could look, how often, and what each could be carrying that doesn't show.**

Two black Labradors can have a yellow puppy. How likely is it, and what else might turn up?

Tell this what each parent carries, and how to read it.

```js
const { young } = require('./takes-after.js');

const litter = young({
  mother: { color: ['B', 'b'], shows: ['E', 'e'] },
  father: { color: ['B', 'b'], shows: ['E', 'e'] },
  looks: [                                             // the first one that fits
    { if: { shows: ['e', 'e'] }, is: 'yellow' },
    { if: { color: ['b', 'b'] }, is: 'chocolate' },
    { is: 'black' },
  ],
  litter: 8,
});

litter.looks.map((x) => [x.is, x.share])   // black 9/16, yellow 4/16, chocolate 3/16
litter.looks[1].any                        // 0.899...  at least one yellow in eight
litter.looks[0].carries.color.b            // 0.666...  two in three of the black ones carry chocolate
```

**`if` is what it has to have.** `['e', 'e']` means two of them. `['O']` means at least one. A rule can ask about several genes at
once. The first rule that fits wins, and the last has no `if`, so there's always an answer.

**`carries` is what doesn't show.** For each look it's how many of them have at least one of each thing. That's the number you
want when you're deciding who to breed next.

**`lost` is for the ones that can't live.** Two horses with frame spotting have a foal with two copies one time in four, and it
dies. Put `lost: [{ if: { frame: ['O', 'O'] }, why: 'lethal white' }]` and they're left out of the shares, and `lost` in the
answer says how many it was. If that isn't 0, don't put those two together.

**`where` is for genes that are close together,** and you can leave it out. `{ a: { on: '3', at: 40 }, b: { on: '3', at: 52 } }`
says they're on chromosome 3, twelve apart, in hundredths of a crossing (a breeder's map calls them centimorgans). Close ones
mostly travel together, so then the order you write each pair in matters: the first of every pair is one strand and the second's
the other.

Eight genes at most. Leave out the ones that don't change anything you're asking.

It's as right as the rules you give it. A gene test will tell you what a dog carries, and looking at it won't.

**What it won't do.** Takes-after knows only the genes and rules you give it; it does NOT do genes tied to sex, or things like height that hundreds of genes share, and no new mutation ever turns up.

From a terminal: `node takes-after.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
