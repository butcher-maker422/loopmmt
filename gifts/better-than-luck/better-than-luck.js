// SPDX-License-Identifier: MIT
// better-than-luck: is your guess any good, or did it get lucky? It tries the same guess in hundreds of wrong places and counts how many did as well.
// It says whether a guess beat luck at this; it does NOT say the guess is right, or good enough to use.
//
//   const { luck } = require('./better-than-luck.js');
//   luck({ guess, truth, wide })
//     guess, truth: lists of the same length, one for each square of a map (or minute, or name). 1 or true where you said yes, and where it was so
//     wide: how many squares to a row, for a map. Leave it out for a list in order, like days
//     known: 1 or true where anybody looked. Leave it out if somebody looked everywhere
//     how: 'slide' (the usual) moves the whole guess somewhere else, so its shape's kept. 'shuffle' deals it out again one by one, and is only for things that have nothing to do with the one beside them
//     least: the nearest it may slide, in squares, 1     times: how many tries, 999     seed: 1     score(guess, truth, known): your own number, bigger is better; the usual is how often a yes was right
//   -> { score, usual, best, times, asGood, odds, beats }
//     score: how you did     usual: how the misplaced copies did, in the middle     best: the best of them     asGood: how many did as well as you or better     odds: (asGood + 1) / (times + 1)     beats: odds of 0.05 or under
//
// WHY SLIDE. Gravel's near gravel, and rain comes in weeks. A blob laid on a clumpy map hits a lot or misses a lot by pure luck, so checking it against the plain share of gravel, or shuffling its squares, calls luck skill. Sliding keeps the blob a blob.
(function (root) {
  'use strict';
  // its own dice, so it's one file with nothing to fetch. For dice a whole game shares, keyed-stream is the Gift to use
  function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function right(guess, truth, known) { let said = 0, hit = 0; for (let i = 0; i < guess.length; i++) if (guess[i] && known[i]) { said++; if (truth[i]) hit++; } return said ? hit / said : 0; }
  function luck(o) {
    const { guess, truth } = o || {}; if (!guess || !truth || guess.length === undefined || guess.length !== truth.length) throw new Error('better-than-luck: guess and truth are lists of the same length');
    const n = guess.length, times = o.times === undefined ? 999 : o.times, wide = o.wide === undefined ? n : o.wide, how = o.how === undefined ? 'slide' : o.how, least = o.least === undefined ? 1 : o.least, known = o.known || Array(n).fill(1), score = o.score || right;
    if (known.length !== n) throw new Error('better-than-luck: known is as long as guess'); if (!(Number.isInteger(times) && times >= 19)) throw new Error('better-than-luck: 19 times or more, or it can never say it beat luck'); if (!(Number.isInteger(wide) && wide > 0 && n % wide === 0)) throw new Error('better-than-luck: wide goes into the length evenly'); if (how !== 'slide' && how !== 'shuffle') throw new Error("better-than-luck: how is 'slide' or 'shuffle'"); if (!(Number.isInteger(least) && least >= 1)) throw new Error('better-than-luck: least is 1 or more');
    const yes = Array.from(guess, (v) => (v ? 1 : 0)), so = Array.from(truth, (v) => (v ? 1 : 0)), saw = Array.from(known, (v) => (v ? 1 : 0)), tall = n / wide;
    const some = (a) => a.some((v, i) => v && saw[i]), none = (a) => a.some((v, i) => !v && saw[i]); if (!some(yes) || !none(yes)) throw new Error('better-than-luck: a guess that never says yes, or never says no, is no guess'); if (!some(so) || !none(so)) throw new Error("better-than-luck: it was so everywhere or nowhere, so there's nothing to get right");
    // everywhere the guess could be moved to, off one side and on at the other
    const round = (d, top) => Math.min(d, top - d), places = []; if (how === 'slide') { for (let k = 1; k < n; k++) if (Math.max(round(Math.floor(k / wide), tall), round(k % wide, wide)) >= least) places.push(k); if (places.length < times) throw new Error('better-than-luck: only ' + places.length + ' other places to slide it to, so ask for ' + places.length + ' times or fewer'); }
    const roll = dice(o.seed === undefined ? 1 : o.seed), mine = score(yes, so, saw), all = []; if (!Number.isFinite(mine)) throw new Error('better-than-luck: score gives a number');
    for (let t = 0; t < times; t++) {
      let moved; if (how === 'shuffle') { moved = yes.slice(); for (let i = n - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [moved[i], moved[j]] = [moved[j], moved[i]]; } } else { const j = t + Math.floor(roll() * (places.length - t)), k = places[j]; places[j] = places[t]; const down = Math.floor(k / wide), over = k % wide; moved = new Array(n); for (let r = 0; r < tall; r++) for (let c = 0; c < wide; c++) moved[((r + down) % tall) * wide + ((c + over) % wide)] = yes[r * wide + c]; }
      all.push(score(moved, so, saw));
    }
    const asGood = all.filter((v) => v >= mine - 1e-12).length, odds = (asGood + 1) / (times + 1); all.sort((a, b) => a - b);
    return { score: mine, usual: all[times >> 1], best: all[times - 1], times, asGood, odds, beats: odds <= 0.05 };
  }
  const api = { luck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.ForestGifts = root.ForestGifts || {}; root.ForestGifts['better-than-luck'] = api; }
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const say = 'node better-than-luck.js FILE.json\n  FILE holds {"guess": [0, 1, ...], "truth": [0, 1, ...], "wide": 40}, and known, how, least, times and seed if you want them. FILE can be - for what is piped in.\n  Exit 0 it beat luck, 3 it did not, 2 the file can\'t be used.\n  It says whether a guess beat luck at this; it does NOT say the guess is right, or good enough to use.';
    const a = process.argv.slice(2); if (a.length === 1 && a[0] === '--help') { console.log(say); process.exit(0); } if (a.length !== 1) { console.error(say); process.exit(2); }
    let got; try { got = luck(JSON.parse(require('fs').readFileSync(a[0] === '-' ? 0 : a[0], 'utf8'))); } catch (e) { console.error(e.message); process.exit(2); } console.log(JSON.stringify(got)); process.exit(got.beats ? 0 : 3);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
