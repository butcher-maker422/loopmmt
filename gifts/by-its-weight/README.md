# by-its-weight

**How long an animal might live and how fast it might go, from nothing but what it weighs.**

Two hundred years ago somebody in the Maine woods told a story about a beaver the size of an ox. How fast would it have
swum? How old would it have got? Nobody measured one, but people have measured a couple of thousand real animals, and
weight explains a good part of both.

```js
const { lives, goes } = require('./by-its-weight.js');   // in a browser: window.ForestGifts['by-its-weight']

lives(20000, 'mammal');      // 22.6 years, about the longest a mammal that size gets
goes(20000, 'swim');         // 32.1 km/h, about the fastest anything that size swims
```

Tell the command what the story claims and it says how many times over that is:

```
$ echo '{"grams":20000,"sort":"mammal","ways":["swim"],"claims":{"swim":90}}' > tale.json
$ node by-its-weight.js at tale.json
{"lives":22.58...,"weight_says":0.57,"goes":{"swim":32.06...},"times":{"swim":2.81}}
```

`weight_says` is how much of the difference between kinds weight accounts for, from nothing to 1. For mammals it's 0.57,
which is a good start. For bats it's 0.027, which means don't bother. Size tells you next to nothing about how long a bat
lives, and this would rather say so than give you a tidy number and keep quiet.

The numbers are from two papers, and they're theirs: how long, from João Pedro de Magalhães, Joana Costa and George
Church (*Journals of Gerontology A*, 2007, Table 1); how fast, from Myriam Hirt, Walter Jetz, Björn Rall and Ulrich Brose
(*Nature Ecology & Evolution*, 2017, Supplementary Table 4).

**What it won't do.** By-its-weight gives what's usual for the size, from two published studies; it does NOT know your animal, and for a few kinds weight says almost nothing.

From a terminal: `node by-its-weight.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
