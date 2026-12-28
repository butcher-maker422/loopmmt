#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// only-here — which squares of a map a change touched, so you only do those over.
//
//   node only-here.js at CASE.json   CASE {"was": world, "now": world, "side": squares, "whole": [path], "skip": [path], "reach": squares}
//
// EDGE: only-here says where two versions differ; it does NOT redraw anything, and it can't see a change you made by writing over the old one.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'only-here says where two versions differ; it does NOT redraw anything, and it can\'t see a change you made by writing over the old one.';
const HELP = 'only-here' + ' ' + VERSION + ' — which squares of a map a change touched, so you only do those over.' + '\n\n  node only-here.js at CASE.json\n\nCASE   ' + '{"was": world, "now": world, "side": squares, "whole": [path], "skip": [path], "reach": squares}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const SPOT = /^(-?\d+),(-?\d+)$/, thing = (v) => v !== null && typeof v === 'object', plain = (v) => thing(v) && !Array.isArray(v) && !(v instanceof Map) && !(v instanceof Set);
// the same thing said the same way, whatever order it was written in
const words = (v) => JSON.stringify(v, (_, x) => (x instanceof Map ? { map: [...x] } : x instanceof Set ? { set: [...x].map((y) => words(y)).sort() } : plain(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x)) || 'nothing';
const none = (v) => v === undefined || v === null || (thing(v) && (v instanceof Map || v instanceof Set ? v.size : Object.keys(v).length) === 0);
// where a thing is, as "r,c": it's written "12,7", or it's a list that starts 12, 7, or it has an `at` or a `cell`
function where(x) { if (typeof x === 'string') return SPOT.test(x) ? x : null; const p = Array.isArray(x) ? x : thing(x) ? x.at || x.cell : null; return Array.isArray(p) && Number.isInteger(p[0]) && Number.isInteger(p[1]) ? p[0] + ',' + p[1] : null; }
// a heap of things that are each on a square -> Map "r,c" -> all that's there; null if any of them isn't on one
function heap(v) {
  if (none(v)) return new Map(); const out = new Map(), add = (k, x) => { if (k === null) return false; out.set(k, (out.has(k) ? out.get(k) + '|' : '') + words(x)); return true; };
  const ok = v instanceof Map ? [...v].every(([k, x]) => add(where(k), x)) : v instanceof Set ? [...v].every((k) => add(where(k), 1)) : Array.isArray(v) ? v.every((x) => add(where(x), x)) : thing(v) && Object.keys(v).every((k) => add(SPOT.test(k) ? k : null, v[k])); return ok ? out : null;
}
// touched(was, now, side, {whole: [path], skip: [path]}) -> {squares: [[r, c], ...], all: [path]}. A map `side` squares each way. `all` names what changed and isn't on a square: if there's anything in it, do the lot
//   whole: a heap to be taken as one thing, like a river: any change in it touches every square of it, was and now       skip: what isn't drawn, or you look after yourself. A path is names with dots, 'weather.wind'
//   Two that are the very same object are taken to be the same, so make a new one when you change something and never write over the old
function touched(was, now, n, o = {}) {
  const on = new Set(), all = [], whole = new Set(o.whole || []), skip = new Set(o.skip || []), spot = (r, c) => { if (r >= 0 && c >= 0 && r < n && c < n) on.add(r * n + c); }, mark = (k) => spot(...k.split(',').map(Number));
  const grid = (v) => Array.isArray(v) && (v.length === n || v.length === n + 1) && v.every((row) => Array.isArray(row) && row.length === v.length && row.every((x) => typeof x === 'number'));
  (function walk(a, b, path) {
    if (a === b || skip.has(path)) return; if (none(a) && none(b)) return;
    if (grid(a) && grid(b) && a.length === b.length) { const corner = a.length === n + 1; a.forEach((row, r) => { if (row !== b[r]) row.forEach((x, c) => { if (x === b[r][c]) return; spot(r, c); if (corner) for (const q of [[r - 1, c], [r, c - 1], [r - 1, c - 1]]) spot(...q); }); }); return; }
    const A = heap(a), B = heap(b); if (A && B) { const before = on.size; for (const [k, v] of A) if (B.get(k) !== v) mark(k); for (const [k, v] of B) if (!A.has(k)) mark(k); const same = A.size === B.size && [...A].every(([k, v]) => B.get(k) === v); if (same) return; if (whole.has(path)) for (const M of [A, B]) for (const k of M.keys()) mark(k); return; }
    if (plain(a) && plain(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], path ? path + '.' + k : k); return; }
    if (words(a) !== words(b)) all.push(path || 'all of it');
  })(was, now, '');
  return { squares: [...on].sort((x, y) => x - y).map((k) => [Math.floor(k / n), k % n]), all: all.sort() };
}
// near(squares, side, reach) -> those and every square within `reach` of one, a corner counting as one off: for a shadow that falls next door
function near(squares, n, reach) { const on = new Set(); for (const [r, c] of squares) for (let y = Math.max(0, r - reach); y <= Math.min(n - 1, r + reach); y++) for (let x = Math.max(0, c - reach); x <= Math.min(n - 1, c + reach); x++) on.add(y * n + x); return [...on].sort((x, y) => x - y).map((k) => [Math.floor(k / n), k % n]); }
// at(case) -> {ok, squares, all, of: how many squares there are}
function at(c) {
  if (!c || typeof c !== 'object' || !thing(c.was) || !thing(c.now)) return no('case'); if (!Number.isInteger(c.side) || c.side < 1 || c.side > 2000) return no('side'); const list = (x) => x === undefined || (Array.isArray(x) && x.every((p) => typeof p === 'string')); if (!list(c.whole) || !list(c.skip)) return no('path');
  if (!(c.reach === undefined || (Number.isInteger(c.reach) && c.reach >= 0 && c.reach <= 50))) return no('reach'); const t = touched(c.was, c.now, c.side, c); return { ok: true, squares: near(t.squares, c.side, c.reach || 0), all: t.all, of: c.side * c.side };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, touched, near, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['only-here'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
