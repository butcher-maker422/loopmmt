#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// no-creases — a smooth ground made from a few heights set far apart.
//
//   node no-creases.js at CASE.json   CASE {"corners": [[...], ...], "apart": squares from one to the next, "window": {"row", "col", "rows", "cols"}}
//
// EDGE: no-creases goes near the heights you give it and not through them; it does NOT keep a peak as high as you said.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'no-creases goes near the heights you give it and not through them; it does NOT keep a peak as high as you said.';
const HELP = 'no-creases' + ' ' + VERSION + ' — a smooth ground made from a few heights set far apart.' + '\n\n  node no-creases.js at CASE.json\n\nCASE   ' + '{"corners": [[...], ...], "apart": squares from one to the next, "window": {"row", "col", "rows", "cols"}}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const whole = Number.isInteger;
// share(t, m) -> how much each of the four corners round it counts, t squares past the second of them. Whole numbers, and they add up to 6 x m x m x m (a cubic B-spline)
const share = (t, m) => [(m - t) ** 3, 3 * t ** 3 - 6 * t * t * m + 4 * m ** 3, -3 * t ** 3 + 3 * t * t * m + 3 * t * m * m + m ** 3, t ** 3], over = (m) => (6 * m ** 3) ** 2;
// height(corner, m, r, c) -> the ground at (r, c), from corner(i, j) for any whole i and j, the corners standing m squares apart
function height(corner, m, r, c) {
  const i = Math.floor(r / m), j = Math.floor(c / m), a = share(r - i * m, m), b = share(c - j * m, m); let s = 0;
  for (let p = 0; p < 4; p++) { let row = 0; for (let q = 0; q < 4; q++) row += b[q] * corner(i + p - 1, j + q - 1); s += a[p] * row; }
  return s / over(m);
}
// sheet(corner, m, {row, col, rows, cols}) -> a whole window of it, [[...], ...]. Each corner is asked for once
function sheet(corner, m, w) {
  const had = new Map(), once = (i, j) => { const k = i + ',' + j; if (!had.has(k)) had.set(k, corner(i, j)); return had.get(k); };
  return Array.from({ length: w.rows }, (_, y) => Array.from({ length: w.cols }, (_, x) => height(once, m, w.row + y, w.col + x)));
}
// at(case) -> {ok, heights}. Off the edge of the corners it goes on as the edge does
function at(c) {
  if (c === null || typeof c !== 'object') return no('case'); const C = c.corners, w = c.window;
  if (!Array.isArray(C) || !C.length || !C.every((r) => Array.isArray(r) && r.length && r.length === C[0].length && r.every((x) => typeof x === 'number' && Math.abs(x) <= 1e6))) return no('corners'); if (!whole(c.apart) || c.apart < 1 || c.apart > 64) return no('apart');
  if (w === null || typeof w !== 'object' || ![w.row, w.col, w.rows, w.cols].every(whole) || w.rows < 1 || w.cols < 1 || Math.max(Math.abs(w.row), Math.abs(w.col)) > 1e6) return no('window'); if (w.rows * w.cols > 250000) return no('too-big');
  const rows = C.length, cols = C[0].length; return { ok: true, heights: sheet((i, j) => C[Math.max(0, Math.min(rows - 1, i))][Math.max(0, Math.min(cols - 1, j))], c.apart, w) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, share, height, sheet, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['no-creases'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
