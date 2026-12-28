#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// gets-up-again — do one thing to a copy of any running world, and hear what held, came back, moved for good or went.
//
//   node gets-up-again.js at CASE.json   CASE {"left": [{name: how much}, ...], "hit": [the same], "wide": steps}: two runs you've already got, the one left alone and the one that was hit
//
// EDGE: gets-up-again says what changed next to a twin nobody touched; it does NOT say why, and it can only see as far ahead as you let the two of them run.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'gets-up-again says what changed next to a twin nobody touched; it does NOT say why, and it can only see as far ahead as you let the two of them run.';
const HELP = 'gets-up-again' + ' ' + VERSION + ' — do one thing to a copy of any running world, and hear what held, came back, moved for good or went.' + '\n\n  node gets-up-again.js at CASE.json\n\nCASE   ' + '{"left": [{name: how much}, ...], "hit": [the same], "wide": steps}: two runs you\'ve already got, the one left alone and the one that was hit' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, NONE = 0.001;
// judge(left, hit, wide) -> {name: {word, low, high, least, most, back?, times?}}. left and hit: what was counted, a step at a time, in the one nobody touched and the one somebody did. wide: how many steps make a stretch, since what goes round and round looks level from far enough back
//   'held' never left what the untouched one does anyway · 'back' left it and came back to stay after `back` steps · 'elsewhere' settled at `times` as much · 'gone' there's none
function judge(left, hit, wide = 20) {
  const is = {};
  for (const k of Object.keys(left[0])) {
    const stretch = (rows) => Array.from({ length: rows.length - wide + 1 }, (_, i) => mean(rows.slice(i, i + wide).map((r) => r[k]))), a = stretch(left), lo = Math.min(...a), hi = Math.max(...a), room = Math.max((hi - lo) * 0.25, Math.abs(hi) * 0.05), low = lo - room, high = hi + room;
    const out = stretch(hit).map((v) => (v >= low && v <= high ? 0 : 1)), n = out.length, half = Math.floor(n / 2), part = (i) => (i < n ? mean(out.slice(i)) : 0), end = mean(hit.slice(-wide).map((r) => r[k])), all = mean(left.map((r) => r[k])), row = { word: '', low, high, least: Math.min(...hit.map((r) => r[k])), most: Math.max(...hit.map((r) => r[k])) };
    row.word = end <= all * NONE ? 'gone' : part(half) > 0.05 ? 'elsewhere' : part(0) <= 0.02 ? 'held' : 'back';      // a thing that wobbles brushes the edge now and then, so back is back nineteen stretches in twenty
    if (row.word === 'back') { let from = 0; while (from < n && (out[from] || part(from) > 0.05)) from++; row.back = from; } if (row.word === 'elsewhere') row.times = all > 0 ? mean(hit.slice(-(half || 1)).map((r) => r[k])) / all : null; is[k] = row;
  } return is;
}
// trial(world, {seed, before, after, wide, done}) -> the same, for a world you hand over as four calls: open(seed) -> S · copy(S) -> S · step(S) · counts(S) -> {name: how much}
//   before: steps to let it settle first. after: how long to watch. done(S, i): what you do to the copy, before its step i. Do it once with `if (i === 0)`, or go on doing it
//   Whatever the world does by chance has to come from what's in S, so two copies left alone stay the same. If they don't, this throws and doesn't guess
function trial(world, { seed = 1, before = 200, after = 200, wide = 20, done = () => {} } = {}) {
  const S = world.open(seed); for (let i = 0; i < before; i++) world.step(S); const T = world.copy(S), U = world.copy(S), run = (W, hurt) => Array.from({ length: after }, (_, i) => { if (hurt) hurt(W, i); world.step(W); return Object.assign({}, world.counts(W)); });
  const left = run(S), twin = run(U), hit = run(T, done); if (JSON.stringify(left) !== JSON.stringify(twin)) throw new Error('two copies left alone went different ways: its chance has to be in what copy() copies'); return judge(left, hit, wide);
}
// at(case) -> {ok, is: {name: row}}, numbers to six places
function at(c) {
  if (!c || typeof c !== 'object') return no('case'); const row = (r) => !!r && typeof r === 'object' && !Array.isArray(r) && Object.values(r).every((x) => Number.isFinite(x) && x >= 0 && x <= 1e9), runs = (R) => Array.isArray(R) && R.length > 0 && R.length <= 20000 && R.every(row); if (!runs(c.left) || !runs(c.hit)) return no('runs');
  const names = Object.keys(c.left[0]).sort().join('\n'); if (![...c.left, ...c.hit].every((r) => Object.keys(r).sort().join('\n') === names)) return no('names'); if (!Number.isInteger(c.wide) || c.wide < 1 || c.wide > Math.min(c.left.length, c.hit.length)) return no('wide');
  const is = judge(c.left, c.hit, c.wide), six = (x) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 + 0 : x); for (const k of Object.keys(is)) for (const f of Object.keys(is[k])) is[k][f] = six(is[k][f]); return { ok: true, is };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, judge, trial, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['gets-up-again'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
