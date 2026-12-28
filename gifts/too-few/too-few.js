#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// too-few — how sure you can be of a middle or a share, and which group really stands apart.
//
//   node too-few.js at CASE.json   CASE {"how": "middle" | "share", "few": how many is enough, "rows": [[group, number], ...]}, and for a share the numbers are 0 and 1
//
// EDGE: too-few says what your numbers can bear; it does NOT say why one group is higher, and it can't mend numbers that were gathered crooked.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'too-few says what your numbers can bear; it does NOT say why one group is higher, and it can\'t mend numbers that were gathered crooked.';
const HELP = 'too-few' + ' ' + VERSION + ' — how sure you can be of a middle or a share, and which group really stands apart.' + '\n\n  node too-few.js at CASE.json\n\nCASE   ' + '{"how": "middle" | "share", "few": how many is enough, "rows": [[group, number], ...]}, and for a share the numbers are 0 and 1' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const up = (L) => L.slice().sort((a, b) => a - b), ODDS = 0.025;
// middle(numbers) -> {value, lo, hi, n}. Ninety-five times in a hundred the true middle is from lo to hi: counted off the numbers themselves, with nothing assumed about their shape. Five or fewer can't say, and lo and hi are null
function middle(L) {
  const v = up(L), n = v.length, h = n >> 1, value = n ? (v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2) : null; if (n < 6) return { value, lo: null, hi: null, n };
  let k = 0, sum = 0, p = -n * Math.LN2; while (sum + Math.exp(p) <= ODDS) { sum += Math.exp(p); p += Math.log((n - k) / (k + 1)); k++; }      // heads in n throws of a fair coin, a head at a time, in logs so a big n doesn't run out of digits
  return { value, lo: v[k - 1], hi: v[n - k], n };
}
// share(yes, n) -> {value, lo, hi, n}. Wilson's: it stays between none and all, and none out of four isn't never
function share(yes, n) { if (!n) return { value: null, lo: null, hi: null, n }; const z = 1.959963984540054, p = yes / n, d = 1 + z * z / n, m = (p + z * z / (2 * n)) / d, e = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return { value: p, lo: Math.max(0, Math.min(p, m - e)), hi: Math.min(1, Math.max(p, m + e)), n }; }
// groups([[group, number], ...], {how: 'middle' | 'share', few: 10}) -> {rows: [{group, value, lo, hi, n, thin}], enough, most, least}. In the order they were met
// `most` is the group whose lowest is above every other's highest, `least` the other way, null where nobody stands clear. A thin group is shown and never counted
function groups(list, { how = 'middle', few = 10 } = {}) {
  const by = new Map(); for (const [g, x] of list) { if (!by.has(g)) by.set(g, []); by.get(g).push(x); }
  const rows = [...by].map(([group, v]) => { const s = how === 'share' ? share(v.reduce((a, b) => a + b, 0), v.length) : middle(v); return Object.assign({ group }, s, { thin: s.n < few || s.lo === null }); });
  const solid = rows.filter((r) => !r.thin); const clear = (is) => { const r = solid.length > 1 && solid.find((r) => solid.every((x) => x === r || is(r, x))); return r ? r.group : null; };
  return { rows, enough: solid.length > 0, most: clear((r, x) => r.lo > x.hi), least: clear((r, x) => r.hi < x.lo) };
}
// at(case) -> {ok, rows, enough, most, least}, numbers to six places
function at(c) {
  if (!c || typeof c !== 'object' || !Array.isArray(c.rows) || c.rows.length > 1e6) return no('case'); const how = c.how === undefined ? 'middle' : c.how, few = c.few === undefined ? 10 : c.few; if (how !== 'middle' && how !== 'share') return no('how'); if (!Number.isInteger(few) || few < 1) return no('few');
  if (!c.rows.every((r) => Array.isArray(r) && r.length === 2 && typeof r[0] === 'string' && Number.isFinite(r[1]) && Math.abs(r[1]) <= 1e9 && (how === 'middle' || r[1] === 0 || r[1] === 1))) return no('row');
  const g = groups(c.rows, { how, few }), six = (x) => (x === null ? null : Math.round(x * 1e6) / 1e6 + 0); return { ok: true, rows: g.rows.map((r) => Object.assign(r, { value: six(r.value), lo: six(r.lo), hi: six(r.hi) })), enough: g.enough, most: g.most, least: g.least };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, middle, share, groups, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['too-few'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
