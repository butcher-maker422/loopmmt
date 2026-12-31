#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// lie-of-the-land — what a piece of ground is like, in nine numbers, and how far yours is from the real thing.
//
//   node lie-of-the-land.js at CASE.json   CASE {"lands": [[[height, ...], ...], ...], "real": [the same, at least two], "step": how far apart the heights are, 1 if you don't say, "deep": how deep a puddle counts, 0.05}; `real` can be left out
//
// EDGE: lie-of-the-land measures a square grid of heights; it does NOT make land, fetch real land for you, or know whether yours is good to look at.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'lie-of-the-land measures a square grid of heights; it does NOT make land, fetch real land for you, or know whether yours is good to look at.';
const HELP = 'lie-of-the-land' + ' ' + VERSION + ' — what a piece of ground is like, in nine numbers, and how far yours is from the real thing.' + '\n\n' + ''.replace(/~/g, '\n') + '  node lie-of-the-land.js at CASE.json\n\nCASE   ' + '{"lands": [[[height, ...], ...], ...], "real": [the same, at least two], "step": how far apart the heights are, 1 if you don\'t say, "deep": how deep a puddle counts, 0.05}; `real` can be left out' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// The nine, in order:
//   steep    how much it climbs on the average, in a hundred: 10 is a meter in ten
//   high     the highest less the lowest
//   near     how fast the ups and downs grow, looking from 1 square off to 4: 1 is smooth as a slide, 0.5 is rough, 0 is gravel
//   far      the same from 4 squares to 16
//   sheer    the steepest steps from a square to the next: one in two hundred is bigger
//   hollow   how much of it would hold a puddle after rain, in a hundred
//   bend     how much the slope changes from one square to the next
//   seams    how many times harder the sharpest line of squares bends than the middling one. About 1 to 3 in real ground. Big numbers are creases, in straight lines, where the pieces were joined
//   square   whether it changes more along the squares than slantwise across them. 1 in real ground
const NAMES = ['steep', 'high', 'near', 'far', 'sheer', 'hollow', 'bend', 'seams', 'square'], LEAST = 24;
const part = (list, p) => { const s = list.slice().sort((x, y) => x - y), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + (k - i) * ((i + 1 < s.length ? s[i + 1] : s[i]) - s[i]); }, mid = (l) => part(l, 0.5), mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
// puddles(h) -> how high the water stands over every square, if it rained till everything was full and ran off the edge. Swept from each corner in turn till nothing changes
function puddles(h) {
  const n = h.length, m = h[0].length, water = new Float64Array(n * m); for (let r = 0; r < n; r++) for (let c = 0; c < m; c++) water[r * m + c] = r && c && r < n - 1 && c < m - 1 ? Infinity : h[r][c];
  for (let more = true, turn = 0; more; turn++) {
    more = turn < 3; for (let i = 1; i < n - 1; i++) for (let j = 1; j < m - 1; j++) { const r = turn & 1 ? n - 1 - i : i, c = turn & 2 ? m - 1 - j : j, k = r * m + c; if (water[k] <= h[r][c]) continue; const low = Math.min(water[k - m - 1], water[k - m], water[k - m + 1], water[k - 1], water[k + 1], water[k + m - 1], water[k + m], water[k + m + 1]), to = Math.max(h[r][c], low); if (to < water[k]) { water[k] = to; more = true; } }
  }
  return water;
}
// read(h, {step: 1, deep: 0.05}) -> the nine, by name. h[r][c] is a height, `step` how far apart they are, in the same measure
function read(h, o) {
  const size = (o && o.step) || 1, deep = o && o.deep !== undefined ? o.deep : 0.05, n = h.length, m = h[0].length, all = h.flat(); let lo = Infinity, hi = -Infinity; for (const z of all) { if (z < lo) lo = z; if (z > hi) hi = z; }
  const step = (a, b) => { let s = 0, q = 0, k = 0; for (let r = 0; r + a < n; r++) for (let c = Math.max(0, -b); c < m && c + b < m; c++) { const d = h[r + a][c + b] - h[r][c]; s += Math.abs(d); q += d * d; k++; } return [s / k, q / k]; }, rms = (d) => Math.sqrt((step(d, 0)[1] + step(0, d)[1]) / 2);
  const next = []; for (let r = 0; r < n; r++) for (let c = 0; c < m; c++) { if (c + 1 < m) next.push(Math.abs(h[r][c + 1] - h[r][c])); if (r + 1 < n) next.push(Math.abs(h[r + 1][c] - h[r][c])); }
  const water = puddles(h); let wet = 0; for (let k = 0; k < all.length; k++) if (water[k] - all[k] >= deep) wet++;
  // how sharply it turns along each line of squares, down and then across
  const turns = (f, a, b) => { const out = []; for (let i = 1; i < a - 1; i++) { let s = 0; for (let j = 0; j < b; j++) s += Math.abs(f(i - 1, j) - 2 * f(i, j) + f(i + 1, j)); out.push(s / b); } return out; }, down = turns((i, j) => h[i][j], n, m), over = turns((i, j) => h[j][i], m, n);
  const worst = (l) => { const most = Math.max(...l); return most < 1e-9 ? 1 : Math.min(99, most / Math.max(mid(l), 1e-9)); }, along = mean([step(5, 0), step(0, 5)].map((x) => x[1])), slant = mean([step(3, 4), step(4, 3), step(3, -4), step(4, -3)].map((x) => x[1]));      // three and four make five, so both are looking the same way off
  const got = [(100 * (step(1, 0)[0] + step(0, 1)[0])) / 2 / size, hi - lo, Math.log2(rms(4) / rms(1)) / 2, Math.log2(rms(16) / rms(4)) / 2, part(next, 0.995), (100 * wet) / all.length, (mean(down) + mean(over)) / 2, (worst(down) + worst(over)) / 2, Math.sqrt(along / slant)];
  return Object.fromEntries(NAMES.map((name, i) => [name, Number.isFinite(got[i]) ? got[i] : 0]));
}
// apart(a, b) -> 0 to 1: two lists of numbers, and the biggest gap between the share of each that's under any one value. 0 is the same, 1 is nothing in common
function apart(p, q) { let g = 0; for (const v of [...p, ...q]) g = Math.max(g, Math.abs(p.filter((x) => x <= v).length / p.length - q.filter((x) => x <= v).length / q.length)); return g; }
// beside(ours, real, {step, deep}) -> [{what, ours, real, apart, self}], worst first. ours, real: lists of lands. `self` is how far real ground is from itself, half of it against the other half, and being nearer than that means nothing
function beside(ours, real, o) {
  const us = ours.map((h) => read(h, o)), all = real.map((h) => read(h, o)), one = real.filter((_, i) => i % 2), k = new Map(real.map((h, i) => [h, all[i]])), odd = one.map((h) => k.get(h)), even = all.filter((_, i) => !(i % 2)), of = (l, w) => l.map((x) => x[w]);
  return NAMES.map((what) => ({ what, ours: mid(of(us, what)), real: mid(of(all, what)), apart: apart(of(us, what), of(even, what)), self: apart(of(odd, what), of(even, what)) })).sort((a, b) => b.apart - b.self - (a.apart - a.self));
}
// at(case) -> {ok, reads: [the nine, for each], beside}
function at(c) {
  const land = (h) => Array.isArray(h) && h.length >= LEAST && Array.isArray(h[0]) && h[0].length >= LEAST && h.every((r) => Array.isArray(r) && r.length === h[0].length && r.every((z) => typeof z === 'number' && Number.isFinite(z) && Math.abs(z) < 1e9));
  if (!c || typeof c !== 'object' || !Array.isArray(c.lands)) return no('lands'); if (!c.lands.every(land) || (c.real !== undefined && !(Array.isArray(c.real) && c.real.every(land)))) return no('land'); if (c.step !== undefined && !(typeof c.step === 'number' && c.step > 0)) return no('step'); if (c.deep !== undefined && !(typeof c.deep === 'number' && c.deep > 0)) return no('deep');
  if (c.real !== undefined && (c.real.length < 2 || !c.lands.length)) return no('real'); return Object.assign({ ok: true, reads: c.lands.map((h) => read(h, c)) }, c.real ? { beside: beside(c.lands, c.real, c) } : {});
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, read, beside, apart, NAMES, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['lie-of-the-land'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
