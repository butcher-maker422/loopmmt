#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// used-to-it — whether something is still worth jumping at, after everything like it that came before.
//
//   node used-to-it.js at CASE.json   CASE {"ear": {"line": 60, "span": 20, "fades": 10}, "came": [[when, how strong], ...]}
//
// EDGE: used-to-it knows how strong a thing was and when; it does NOT know whether it was dangerous.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'used-to-it knows how strong a thing was and when; it does NOT know whether it was dangerous.';
const HELP = 'used-to-it' + ' ' + VERSION + ' — whether something is still worth jumping at, after everything like it that came before.' + '\n\n  node used-to-it.js at CASE.json\n\nCASE   ' + '{"ear": {"line": 60, "span": 20, "fades": 10}, "came": [[when, how strong], ...]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const DOUBT = 0.3, MIDDLE = 0.5, KEEPS = 8, MOST = 10000;
// under(z) -> the chance a normal draw is below z (Abramowitz and Stegun 7.1.26, good to 1.5e-7)
function under(z) { const x = Math.abs(z) / Math.SQRT2, q = 1 / (1 + 0.3275911 * x), e = 1 - (((((1.061405429 * q - 1.453152027) * q + 1.421413741) * q - 0.284496736) * q + 0.254829592) * q) * Math.exp(-x * x); return z < 0 ? (1 - e) / 2 : (1 + e) / 2; }
// solve(A, b) -> x with A x = b, for a small one with a heavy middle
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => r.concat([b[i]])); for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; }
  const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k]; x[i] = s / M[i][i]; } return x;
}
// hear(past, now, ear) -> {act, past}: `act`, the chance in a thousand it's worth acting on, given everything lately; `past`, what to hand in next time
//   past: [[when, how strong], ...] of one kind of thing, or nothing    now: [when, how strong]
//   ear: {line: how strong a first one must be to be worth it about four times in ten, span: how much stronger is a lot stronger, fades: how long before one is mostly forgotten}
function hear(past, now, ear) {
  const all = (past || []).filter((p) => p[0] <= now[0]).concat([now]).slice(-KEEPS), x = all.map((p) => MIDDLE + (p[1] - ear.line) / ear.span), near = (a, b) => Math.exp(-((a - b) ** 2) / (2 * ear.fades ** 2));
  const K = all.map((p, i) => all.map((q, j) => near(p[0], q[0]) + (i === j ? DOUBT : 0))), k = all.map((p) => near(p[0], now[0])), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const mean = dot(k, solve(K, x)), sure = Math.sqrt(Math.max(1e-9, 1 - dot(k, solve(K, k)))); return { act: Math.round(1000 * under((mean - MIDDLE) / sure)), past: all };
}
const num = (v) => typeof v === 'number' && Number.isFinite(v);
// at(case) -> {ok, act: [one for each that came]}
function at(c) {
  if (c === null || typeof c !== 'object' || !Array.isArray(c.came) || c.ear === null || typeof c.ear !== 'object') return no('case');
  if (!num(c.ear.line) || !(num(c.ear.span) && c.ear.span > 0) || !(num(c.ear.fades) && c.ear.fades > 0)) return no('ear'); if (c.came.length > MOST) return no('too-many');
  if (c.came.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every(num))) return no('came'); if (c.came.some((p, i) => i && p[0] < c.came[i - 1][0])) return no('order');
  let past = []; return { ok: true, act: c.came.map((p) => { const r = hear(past, p, c.ear); past = r.past; return r.act; }) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, hear, KEEPS, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['used-to-it'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
