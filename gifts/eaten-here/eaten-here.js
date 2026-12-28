#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// eaten-here — where a thing that's picked up in one place gets put down, when it rides inside something that moves.
//
//   node eaten-here.js at CASE.json   CASE {"hours": 2 or [least, usual, most], "lets": [the places it will let go], "meals": [[when, x, y, what], ...], "went": [[when, x, y, place], ...]}
//
// EDGE: eaten-here follows the walk you give it; it does NOT know where an animal goes, or whether a seed comes up.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'eaten-here follows the walk you give it; it does NOT know where an animal goes, or whether a seed comes up.';
const HELP = 'eaten-here' + ' ' + VERSION + ' — where a thing that\'s picked up in one place gets put down, when it rides inside something that moves.' + '\n\n  node eaten-here.js at CASE.json\n\nCASE   ' + '{"hours": 2 or [least, usual, most], "lets": [the places it will let go], "meals": [[when, x, y, what], ...], "went": [[when, x, y, place], ...]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MOST = 20000, num = (x) => typeof x === 'number' && Number.isFinite(x);
// ride(meals, went, {hours, lets}) -> [{t, x, y, place, of: [the meals], far: [how far each came]}]
//   meals [{t, x, y, what}] and went [{t, x, y, place}], each in the order it happened     hours: how long a thing rides, or [least, usual, most]     lets(place) -> will it let go there
// Each meal rides a time of its own between the least and the most, worked out from which meal it was: no dice, so it plays back the same
function ride(meals, went, { hours, lets }) {
  const [least, , most] = Array.isArray(hours) ? hours : [hours, hours, hours], due = new Map(meals.map((m, n) => [m, m.t + least + (most - least) * (((n * 7919 + 13) % 101) / 101)])), out = []; let inside = meals.slice();
  for (const w of went) {
    if (!inside.length) break; if (!lets(w.place)) continue;
    const ready = inside.filter((m) => due.get(m) <= w.t); if (!ready.length) continue;
    inside = inside.filter((m) => !ready.includes(m)); out.push({ t: w.t, x: w.x, y: w.y, place: w.place, of: ready, far: ready.map((m) => Math.hypot(w.x - m.x, w.y - m.y)) });
  }
  return out;
}
// shadow(drops) -> how far each went, nearest first          left(meals, drops) -> the ones still inside when the walk ran out
const shadow = (drops) => drops.flatMap((d) => d.far).sort((a, b) => a - b), left = (meals, drops) => { const gone = new Set(drops.flatMap((d) => d.of)); return meals.filter((m) => !gone.has(m)); };
// at(case) -> {ok, drops: [{t, x, y, place, of: [which meals, by number], far}], shadow, inside: [which are still in there]}
function at(c) {
  if (c === null || typeof c !== 'object') return no('case'); const H = c.hours;
  if (!(num(H) && H >= 0) && !(Array.isArray(H) && H.length === 3 && H.every(num) && H[0] >= 0 && H[1] >= H[0] && H[2] >= H[1])) return no('hours'); if (!Array.isArray(c.lets) || !c.lets.every((p) => typeof p === 'string')) return no('lets');
  const list = (L) => Array.isArray(L) && L.every((r) => Array.isArray(r) && r.length === 4 && num(r[0]) && num(r[1]) && num(r[2]) && typeof r[3] === 'string'); if (!list(c.meals)) return no('meals'); if (!list(c.went)) return no('went');
  if (c.meals.length > MOST || c.went.length > MOST) return no('too-many'); if ([c.meals, c.went].some((L) => L.some((r, i) => i && r[0] < L[i - 1][0]))) return no('order');
  const meals = c.meals.map(([t, x, y, what]) => ({ t, x, y, what })), which = new Map(meals.map((m, i) => [m, i])), drops = ride(meals, c.went.map(([t, x, y, place]) => ({ t, x, y, place })), { hours: H, lets: (p) => c.lets.includes(p) });
  return { ok: true, drops: drops.map((d) => Object.assign({}, d, { of: d.of.map((m) => which.get(m)) })), shadow: shadow(drops), inside: left(meals, drops).map((m) => which.get(m)) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, ride, shadow, left, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['eaten-here'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
