#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// ditch-pipe — how much land drains down a road's ditch past each point, and what size of pipe a driveway over it wants.
//
//   node ditch-pipe.js at CASE.json   CASE {"heights": [along the road], "ends": [acres draining in at the first end, at the last], "level": the most a ditch is dug through, "town": {"none_under", "least", "inches", "sold": [sizes]}}
//
// EDGE: ditch-pipe uses your town's rule of thumb on the heights you give it; it does NOT stand in for the road commissioner, who has the last word on a real one.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'ditch-pipe uses your town\'s rule of thumb on the heights you give it; it does NOT stand in for the road commissioner, who has the last word on a real one.';
const HELP = 'ditch-pipe' + ' ' + VERSION + ' — how much land drains down a road\'s ditch past each point, and what size of pipe a driveway over it wants.' + '\n\n  node ditch-pipe.js at CASE.json\n\nCASE   ' + '{"heights": [along the road], "ends": [acres draining in at the first end, at the last], "level": the most a ditch is dug through, "town": {"none_under", "least", "inches", "sold": [sizes]}}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const num = (x) => typeof x === 'number' && Number.isFinite(x), up = (x) => num(x) && x >= 0;
// comes(heights, ends, level) -> for each point along the road, the acres that drain past it
//   Water comes in at an end the road runs down from, goes on down, and stops where it would have to climb more than `level`. A road that's level all the way runs one way, from its higher end; from the end with more behind it, if they're the same
function comes(heights, ends, level) {
  const n = heights.length, out = new Array(n).fill(0), there = Array.from({ length: n }, (_, i) => i), back = there.slice().reverse();
  const goes = (order) => { const h = heights[order[0]], i = order.find((k) => Math.abs(heights[k] - h) > level); return i === undefined ? 0 : Math.sign(heights[i] - h); };      // past the ripples: -1 down into here, 1 up, 0 level all the way
  const first = heights[0] > heights[n - 1] || (heights[0] === heights[n - 1] && ends[0] >= ends[1]), runsIn = (order, mine) => { const g = goes(order); return g < 0 || (g === 0 && mine); };
  const run = (order, acres) => { let low = Infinity; for (const i of order) { if (heights[i] > low + level) return; low = Math.min(low, heights[i]); out[i] += acres; } };
  if (runsIn(there, first)) run(there, ends[0]); if (runsIn(back, !first)) run(back, ends[1]); return out;
}
// pipe(town, acres) -> inches across, or 0 where nothing's needed. town {none_under: acres, least: the smallest allowed, inches: to begin with, and one more for each acre, sold: the sizes there are, small to big}
const pipe = (town, acres) => { if (acres < town.none_under) return 0; const asks = Math.max(town.least, town.inches + acres); return town.sold.find((s) => s >= asks) || town.sold[town.sold.length - 1]; };
// at(case) -> {ok, acres: [...], pipes: [...], too_small: [the points where even the biggest one sold isn't enough]}
function at(c) {
  if (c === null || typeof c !== 'object') return no('case'); if (!Array.isArray(c.heights) || c.heights.length < 2 || c.heights.length > 100000 || !c.heights.every(num)) return no('heights'); if (!Array.isArray(c.ends) || c.ends.length !== 2 || !c.ends.every(up)) return no('ends'); if (!up(c.level)) return no('level');
  const T = c.town; if (T === null || typeof T !== 'object' || ![T.none_under, T.least, T.inches].every(up) || !Array.isArray(T.sold) || !T.sold.length || !T.sold.every((s, i) => num(s) && s > 0 && (!i || s > T.sold[i - 1]))) return no('town');
  const acres = comes(c.heights, c.ends, c.level), pipes = acres.map((a) => pipe(T, a)); return { ok: true, acres, pipes, too_small: acres.map((a, i) => (pipes[i] && pipes[i] < Math.max(T.least, T.inches + a) ? i : -1)).filter((i) => i >= 0) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, comes, pipe, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['ditch-pipe'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
