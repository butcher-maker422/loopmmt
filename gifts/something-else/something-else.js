#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// something-else — which few of a lot of things to show next, so they're unlike what somebody has seen and unlike each other.
//
//   node something-else.js at CASE.json   CASE {"those": [{"hills": 3, "water": 0.2}, ...], "seen": [the same kind of row, ...] or left out, "n": 5}
//
// EDGE: something-else knows only the numbers you give it; it does NOT know which ones are any good.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'something-else knows only the numbers you give it; it does NOT know which ones are any good.';
const HELP = 'something-else' + ' ' + VERSION + ' — which few of a lot of things to show next, so they\'re unlike what somebody has seen and unlike each other.' + '\n\n  node something-else.js at CASE.json\n\nCASE   ' + '{"those": [{"hills": 3, "water": 0.2}, ...], "seen": [the same kind of row, ...] or left out, "n": 5}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MOST = 5000, num = (x) => typeof x === 'number' && Number.isFinite(x), plain = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
// scales(those, seen) -> {name: how far that number runs, least to most}, so meters and per cents count the same
function scales(those, seen) {
  const size = {}; for (const k of Object.keys(those[0] || {})) { const all = [...those, ...seen].map((r) => r[k]); size[k] = all.reduce((m, v) => Math.max(m, v), -Infinity) - all.reduce((m, v) => Math.min(m, v), Infinity); } return size;
}
// unlike(a, b, size) -> how different two are: 0 the same, 1 as different as any two could be
function unlike(a, b, size) { const names = Object.keys(size); return names.length ? Math.sqrt(names.reduce((n, k) => n + (size[k] ? ((a[k] - b[k]) / size[k]) ** 2 : 0), 0) / names.length) : 0; }
// pick(those, seen, n) -> [{i, off}, ...]: places in the list, each the one farthest from its nearest neighbor among the seen and the picked. off is that distance, or null for a first pick with nothing to be unlike
function pick(those, seen, n) {
  const size = scales(those, seen), near = those.map(() => Infinity), took = new Set(), out = [];
  for (let i = 0; i < those.length; i++) for (const s of seen) near[i] = Math.min(near[i], unlike(those[i], s, size));
  while (out.length < n && out.length < those.length) {
    let best = -1, most = 0; for (let i = 0; i < those.length; i++) { if (took.has(i)) continue; const d = near[i], first = best < 0; if (d > most || first) { most = d; best = i; } }
    took.add(best); out.push({ i: best, off: most === Infinity ? null : most }); for (let i = 0; i < those.length; i++) near[i] = Math.min(near[i], unlike(those[i], those[best], size));
  }
  return out;
}
// at(case) -> {ok, picks: [{i, off}]}
function at(c) {
  if (!plain(c) || !Array.isArray(c.those)) return no('case'); const seen = c.seen === undefined ? [] : c.seen; if (!Array.isArray(seen)) return no('case'); if (c.those.length + seen.length > MOST) return no('too-many');
  const names = Object.keys(c.those[0] || seen[0] || {}).sort().join('\n'); if ([...c.those, ...seen].some((r) => !plain(r) || Object.keys(r).sort().join('\n') !== names || !Object.values(r).every(num))) return no('row');
  if (!Number.isInteger(c.n) || c.n < 0) return no('n'); return { ok: true, picks: pick(c.those, seen, c.n) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, scales, unlike, pick, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['something-else'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
