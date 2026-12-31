#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// no-more-acorns: take the acorns out of a wood, and see what becomes of the mice and the owls.
//
//   node no-more-acorns.js        with good-year.js and gets-up-again.js in the same folder
//
// Good Year makes a wood that goes up and down by itself. Gets Up Again keeps an untouched twin and says what your meddling did.
// Neither knows the other's there. The ten lines under "the join" are all it takes.
//
// It started with somebody outside the house trying it (29 December 2026), and it found something wrong with Gets Up Again that neither Gift's own tests had.
'use strict';
const GoodYear = require('./good-year.js'), GetsUpAgain = require('./gets-up-again.js');

// a wood: forty oaks, some other seeds, mice that eat both, and owls that eat the mice. `frost` is the chance a spring kills every flower on the oaks
const wood = (frost) => ({ things: {
  acorns: { nuts: { trees: 40, needs: 3, cost: 4, shy: 1.5, weather: 0.3, frost }, heaviest: 400, falls: 270, rots: 1.5, scarce: 20 },
  seeds: { most: 40, grows: 3, scarce: 20 },
  mouse: { weighs: 20, eats: { acorns: 1, seeds: 0.5 }, scarce: 0.5 },
  owl: { weighs: 700, eats: { mouse: 1 }, scarce: 0.02, other: 0.002 },
} });

// the join: Gets Up Again wants a world as four calls, and Good Year can be put down and picked up again
const world = {
  open: (seed) => ({ seed, frost: 0.05, was: null, now: null }),
  copy: (S) => JSON.parse(JSON.stringify(S)),
  step(S) { const w = GoodYear.open(wood(S.frost), { seed: S.seed, from: S.was || undefined }), y = w.year(); S.was = JSON.parse(JSON.stringify(w.save())); S.now = { mice: y.of.mouse, owls: y.of.owl }; },
  counts: (S) => S.now,
};

const WOODS = 20, words = { mice: {}, owls: {} }, short = { mice: 0, owls: 0 }, left = { mice: [], owls: [] };
for (let seed = 1; seed <= WOODS; seed++) {
  // forty years to settle, then a killing frost every spring for eighty, looked at five years at a time
  const is = GetsUpAgain.trial(world, { seed, before: 40, after: 80, wide: 5, done: (S) => { S.frost = 1; } });
  for (const who of ['mice', 'owls']) { const row = is[who]; words[who][row.word] = (words[who][row.word] || 0) + 1; left[who].push(row.times); if (row.looks[5] === 'held') short[who]++; }
}
const share = (x) => Math.round(100 * x) + '%';
const many = (w) => Object.entries(w).map(([word, n]) => word + ' in ' + n).join(', ');
console.log(WOODS + ' woods, each beside a twin nobody touched.');
console.log('No acorns in ours for eighty years.');
for (const who of ['mice', 'owls']) {
  console.log('\n' + who);
  console.log('  as many as the twin has:     ' + share(Math.min(...left[who])) + ' to ' + share(Math.max(...left[who])));
  console.log('  Gets Up Again says:          ' + many(words[who]));
  console.log('  five years at a time, held:  ' + short[who] + ' of ' + WOODS);
}
console.log('\nNobody laid a hand on a mouse or an owl.');
