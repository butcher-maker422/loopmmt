#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// bubble — what to have ready round whoever's looking, on a world too big to have all of.
//
//   node bubble.js at CASE.json   CASE {"size": 100, "rings": [2, 1, 0], "keep": 30, "slack": 0.25 or left out, "does": [["over", x, y], ["give", column, row, level], ["move"], ["show"], ...]}
//
// EDGE: bubble says what to make next and what may be shown; it does NOT make or draw anything, and it never guesses where they'll go.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'bubble says what to make next and what may be shown; it does NOT make or draw anything, and it never guesses where they\'ll go.';
const HELP = 'bubble' + ' ' + VERSION + ' — what to have ready round whoever\'s looking, on a world too big to have all of.' + '\n\n  node bubble.js at CASE.json\n\nCASE   ' + '{"size": 100, "rings": [2, 1, 0], "keep": 30, "slack": 0.25 or left out, "does": [["over", x, y], ["give", column, row, level], ["move"], ["show"], ...]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// bubble({size, reach, wants, keep, slack}) -> b. The world's cut into square places, `size` a side, named [column, row]
//   reach: how many places each way are in the picture     wants(ring) -> how good a place that many rings out ought to be: 0 is the plainest, and more is better
//   keep: how many places to hold on to                    slack: how far out of a place you go before you've left it, as a part of one
function bubble({ size, reach, wants, keep, slack = 0.25 }) {
  const have = new Map(), name = (i, j) => i + ',' + j, places = (k) => k.split(',').map(Number), ring = (i, j, h) => Math.max(Math.abs(i - h[0]), Math.abs(j - h[1])); let hub = [0, 0], asked = [0, 0], up = new Map(), gone = [];
  const near = (v, i) => { const t = v / size - i; return t < -slack || t > 1 + slack ? Math.floor(v / size) : i; };
  // the best there is of a place, if it's at least as good as `level`
  const good = (k, level) => { let best = null; for (const [l, it] of have.get(k) || []) if (l >= level && (!best || l > best.level)) best = { level: l, it }; return best; };
  // list(h) -> [[column, row, how good], ...], nearest first: what to make
  function list(h = hub) {
    const out = []; for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) { const n = Math.max(Math.abs(a), Math.abs(b)); out.push([h[0] + a, h[1] + b, wants(n), n, a * a + b * b]); }
    return out.sort((x, y) => x[3] - y[3] || x[4] - y[4] || x[0] - y[0] || x[1] - y[1]).map((x) => x.slice(0, 3));
  }
  return {
    // over(x, y) -> the place they've moved to, once, or null. Say where they are as often as you like; make list(place) when it answers
    over(x, y) { const to = [near(x, asked[0]), near(y, asked[1])]; if (to[0] === asked[0] && to[1] === asked[1]) return null; asked = to; return to; },
    // give(i, j, level, it) -> hold one that's been made
    give(i, j, level, it) { const k = name(i, j); if (!have.has(k)) have.set(k, new Map()); const h = have.get(k); if (h.has(level)) return; h.set(level, it); },
    // move(place) -> true and the picture's round there now, or false when they've gone on since
    move(h) { if (h[0] !== asked[0] || h[1] !== asked[1]) return false; hub = h; return true; },
    list, has: (i, j, level = 0) => !!good(name(i, j), level),
    // picture() -> {put: [[name, it, level], ...], drop: [name, ...]}: what to change in what's drawn. Nothing new, nothing in it
    picture() {
      const want = list(), put = [], drop = [], shown = new Set(), first = want.find(([i, j, level]) => level && !good(name(i, j), level)), whole = first ? ring(first[0], first[1], hub) : Infinity;
      for (const [i, j, level] of want) { const k = name(i, j), now = up.get(k), best = ring(i, j, hub) < whole ? good(k, level) : (now || good(k, 0)); if (!best) continue; shown.add(k); if (now && now.it === best.it) continue; up.set(k, best); put.push([k, best.it, best.level]); }
      for (const k of [...up.keys()]) if (!shown.has(k)) { up.delete(k); drop.push(k); }
      const off = (k) => Math.min(ring(...places(k), hub), ring(...places(k), asked)), over = have.size - keep;
      if (over > 0) for (const k of [...have.keys()].sort((p, q) => off(q) - off(p)).slice(0, over)) if (!shown.has(k) && off(k) > reach) { have.delete(k); gone.push(k); }
      return { put, drop };
    },
    // forgot() -> the places let go since you last asked
    forgot() { const g = gone; gone = []; return g; }, get held() { return have.size; }, get asked() { return asked; }, get hub() { return hub; },
  };
}
const MOST = 20000, num = (x) => typeof x === 'number' && Number.isFinite(x), whole = (x) => Number.isInteger(x) && x >= 0;
const STEPS = { over: (d) => d.length === 3 && num(d[1]) && num(d[2]), give: (d) => d.length === 4 && Number.isInteger(d[1]) && Number.isInteger(d[2]) && whole(d[3]), move: (d) => d.length === 1, show: (d) => d.length === 1 };
// at(case) -> {ok, says: [each step's], make: what's still to make, nearest first, held}
function at(c) {
  if (c === null || typeof c !== 'object' || !Array.isArray(c.does)) return no('case'); if (!num(c.size) || c.size <= 0) return no('size'); if (!Array.isArray(c.rings) || !c.rings.length || c.rings.length > 40 || !c.rings.every(whole)) return no('rings');
  if (!whole(c.keep)) return no('keep'); if (c.slack !== undefined && !(num(c.slack) && c.slack >= 0)) return no('slack'); if (c.does.length > MOST) return no('too-many'); if (!c.does.every((d) => Array.isArray(d) && Object.hasOwn(STEPS, d[0]) && STEPS[d[0]](d))) return no('step');
  const b = bubble({ size: c.size, reach: c.rings.length - 1, wants: (n) => c.rings[n], keep: c.keep, slack: c.slack });
  const says = c.does.map(([what, x, y, level]) => { if (what === 'over') return b.over(x, y); if (what === 'give') { b.give(x, y, level, x + ',' + y + '@' + level); return null; } if (what === 'move') return b.move(b.asked); const p = b.picture(); return { put: p.put.map((q) => q[1]), drop: p.drop, forgot: b.forgot().sort() }; });
  return { ok: true, says, make: b.list().filter(([i, j, level]) => !b.has(i, j, level)), held: b.held };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, bubble, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['bubble'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
