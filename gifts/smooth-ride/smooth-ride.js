#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// smooth-ride — the line nearest a bumpy one that never bends or climbs faster than you'll allow.
//
//   node smooth-ride.js at CASE.json   CASE {"ground": [height, ...], "bend": the most the climb may change from one step to the next, "climb": the most it may rise or fall in a step}
//
// EDGE: smooth-ride draws one line along one way; it does NOT choose the way, know what your ground's made of, or say what's safe for a real road.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'smooth-ride draws one line along one way; it does NOT choose the way, know what your ground\'s made of, or say what\'s safe for a real road.';
const HELP = 'smooth-ride' + ' ' + VERSION + ' — the line nearest a bumpy one that never bends or climbs faster than you\'ll allow.' + '\n\n  node smooth-ride.js at CASE.json\n\nCASE   ' + '{"ground": [height, ...], "bend": the most the climb may change from one step to the next, "climb": the most it may rise or fall in a step}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const SLACK = 1e-9, STIFFEST = 1e9;
// stiff(ground, lam) -> the heights nearest the ground for a rod that stiff: least squares on how far off it is, and `lam` times how much it bends. Five to a row, solved straight through, so a long way's no trouble
function stiff(ground, lam) {
  const n = ground.length, a = new Array(n).fill(1), b = new Array(n).fill(0), c = new Array(n).fill(0), D = [], p = [], q = [], y = [], x = new Array(n);
  for (let i = 1; i < n - 1; i++) { a[i - 1] += lam; a[i] += 4 * lam; a[i + 1] += lam; b[i - 1] -= 2 * lam; b[i] -= 2 * lam; c[i - 1] += lam; }
  for (let i = 0; i < n; i++) { const P = i > 0 ? p[i - 1] : 0, Q = i > 1 ? q[i - 2] : 0; D[i] = a[i] - (i > 0 ? P * P * D[i - 1] : 0) - (i > 1 ? Q * Q * D[i - 2] : 0); p[i] = (b[i] - (i > 0 ? P * D[i - 1] * q[i - 1] : 0)) / D[i]; q[i] = c[i] / D[i]; y[i] = ground[i] - (i > 0 ? P * y[i - 1] : 0) - (i > 1 ? Q * y[i - 2] : 0); }
  for (let i = n - 1; i >= 0; i--) x[i] = y[i] / D[i] - (i + 1 < n ? p[i] * x[i + 1] : 0) - (i + 2 < n ? q[i] * x[i + 2] : 0); return x;
}
// the straight line nearest it, which is what a rod comes to when it won't bend at all
function straight(g) { const n = g.length, mx = (n - 1) / 2, my = g.reduce((s, v) => s + v, 0) / n; let up = 0, by = 0; g.forEach((v, i) => { up += (i - mx) * (v - my); by += (i - mx) ** 2; }); return g.map((_, i) => my + (by ? up / by : 0) * (i - mx)); }
// ride(ground, {bend, climb}) -> {holds, line, cut, fill, steepest, sharpest}. Heights a step apart. bend: the most the climb may change from one step to the next. climb: the most it may rise or fall in one step
//   The least stiff line that keeps to both. Where none can (the whole way's too steep), `holds` is false and the line is the straight one, the best there is
function ride(ground, { bend, climb = Infinity }) {
  const most = (z) => { let step = 0, turn = 0; for (let i = 1; i < z.length; i++) { step = Math.max(step, Math.abs(z[i] - z[i - 1])); if (i > 1) turn = Math.max(turn, Math.abs(z[i] - 2 * z[i - 1] + z[i - 2])); } return [step, turn]; };
  const holds = (z) => { const [step, turn] = most(z); return turn <= bend + SLACK && step <= climb + SLACK; };
  const told = (z, ok) => { let cut = 0, fill = 0; z.forEach((v, i) => { cut = Math.max(cut, ground[i] - z[i]); fill = Math.max(fill, z[i] - ground[i]); }); const [steepest, sharpest] = most(z); return { holds: ok, line: z, cut, fill, steepest, sharpest }; };
  if (holds(ground)) return told(ground.slice(), true);
  let lo = 0, hi = 1, z = stiff(ground, hi); while (!holds(z) && hi < STIFFEST) { lo = hi; hi *= 4; z = stiff(ground, hi); }
  if (!holds(z)) { z = straight(ground); if (!holds(z)) return told(straight(ground), false); return told(z, true); }
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2, t = stiff(ground, mid); if (holds(t)) { hi = mid; z = t; } else lo = mid; } return told(z, true);
}
// at(case) -> {ok, holds, line, cut, fill, steepest, sharpest}, to four places
function at(c) {
  if (!c || typeof c !== 'object') return no('case'); if (!Array.isArray(c.ground) || c.ground.length < 2 || c.ground.length > 20000 || !c.ground.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e6)) return no('ground');
  if (!(Number.isFinite(c.bend) && c.bend > 0) || !(c.climb === undefined || (Number.isFinite(c.climb) && c.climb > 0))) return no('most'); const four = (x) => Math.round(x * 1e4) / 1e4 + 0, r = ride(c.ground, c);
  return { ok: true, holds: r.holds, line: r.line.map(four), cut: four(r.cut), fill: four(r.fill), steepest: four(r.steepest), sharpest: four(r.sharpest) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, ride, stiff, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['smooth-ride'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
