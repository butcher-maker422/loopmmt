#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// by-its-weight — how long an animal might live and how fast it might go, from nothing but what it weighs.
//
//   node by-its-weight.js at CASE.json   CASE {"grams": 20000, "sort": "mammal", "ways": ["run", "swim", "fly"], "claims": {"lives", "run", "swim", "fly"} or left out}
//
// EDGE: by-its-weight gives what's usual for the size, from two published studies; it does NOT know your animal, and for a few kinds weight says almost nothing.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'by-its-weight gives what\'s usual for the size, from two published studies; it does NOT know your animal, and for a few kinds weight says almost nothing.';
const HELP = 'by-its-weight' + ' ' + VERSION + ' — how long an animal might live and how fast it might go, from nothing but what it weighs.' + '\n\n  node by-its-weight.js at CASE.json\n\nCASE   ' + '{"grams": 20000, "sort": "mammal", "ways": ["run", "swim", "fly"], "claims": {"lives", "run", "swim", "fly"} or left out}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// years = a x grams^b, and how much of the difference between kinds the weight accounts for (R squared, 0 to 1). De Magalhaes, Costa and Church 2007, Table 1. Whales aren't in `mammal`, and neither are bats
const LIVES = { bat: [13.7, 0.05, 0.027], mammal: [3.34, 0.193, 0.57], primate: [6.47, 0.189, 0.57], songbird: [4.18, 0.274, 0.32], bird: [7.02, 0.174, 0.26], reptile: [10.4, 0.137, 0.35], amphibian: [15, 0.069, 0.046], other: [6.32, 0.139, 0.4] };
// kilometers an hour = a x kg^b x (1 - e^(-h x kg^i)): a big one runs out of push before it's got up to speed. Hirt, Jetz, Rall and Brose 2017, Supplementary Table 4
const GOES = { fly: { a: 142.8, b: 0.24, h: 2.4, i: -0.72 }, run: { a: 25.5, b: 0.26, h: 22, i: -0.6 }, swim: { a: 11.2, b: 0.36, h: 19.5, i: -0.56 } };
// lives(grams, sort) -> the longest one's likely known to have lived, in years          goes(grams, way) -> the fastest anything that size is likely to go, in kilometers an hour
const lives = (grams, sort) => { const [a, b] = LIVES[sort]; return a * Math.pow(grams, b); };
const goes = (grams, way) => { const kg = grams / 1000, { a, b, h, i } = GOES[way]; return a * Math.pow(kg, b) * (1 - Math.exp(-h * Math.pow(kg, i))); };
// times(claim, usual) -> how many times over, to a hundredth
const times = (claim, usual) => Math.round(100 * claim / usual) / 100;
// at(case) -> {ok, lives, weight_says: the R squared of that, goes: {way: km/h}, times: {what was claimed: how many times over}}
function at(c) {
  if (c === null || typeof c !== 'object') return no('case'); const num = (x) => typeof x === 'number' && Number.isFinite(x); if (!num(c.grams) || c.grams < 1e-6 || c.grams > 1e9) return no('grams'); if (!Object.hasOwn(LIVES, c.sort)) return no('sort');
  if (!Array.isArray(c.ways) || !c.ways.every((w) => Object.hasOwn(GOES, w))) return no('ways'); const said = c.claims === undefined ? {} : c.claims; if (said === null || typeof said !== 'object' || !Object.entries(said).every(([k, v]) => (k === 'lives' || c.ways.includes(k)) && num(v) && v >= 0)) return no('claims');
  const out = { ok: true, lives: lives(c.grams, c.sort), weight_says: LIVES[c.sort][2], goes: Object.fromEntries(c.ways.map((w) => [w, goes(c.grams, w)])) };
  out.times = Object.fromEntries(Object.entries(said).map(([k, v]) => [k, times(v, k === 'lives' ? out.lives : out.goes[k])])); return out;
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, LIVES, GOES, lives, goes, times, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['by-its-weight'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
