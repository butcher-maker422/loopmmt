#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// good-year — how many there are of everything, year after year, from who eats what and how much each weighs.
//
//   node good-year.js at CASE.json   CASE {"web": {"things": {id: {"most", "grows", "scarce"} | {"nuts": {...}, "heaviest", "falls", "rots", "scarce"} | {"weighs", "eats": {id: 0 to 1}, "scarce", ...}}, "alone"?}, "seed": n, "years": 1 to 200}
//
// EDGE: good-year gives a wood that has good years and bad ones; it does NOT say what will happen in yours.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'good-year gives a wood that has good years and bad ones; it does NOT say what will happen in yours.';
const HELP = 'good-year' + ' ' + VERSION + ' — how many there are of everything, year after year, from who eats what and how much each weighs.' + '\n\n  node good-year.js at CASE.json\n\nCASE   ' + '{"web": {"things": {id: {"most", "grows", "scarce"} | {"nuts": {...}, "heaviest", "falls", "rots", "scarce"} | {"weighs", "eats": {id: 0 to 1}, "scarce", ...}}, "alone"?}, "seed": n, "years": 1 to 200}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

  const mix = (n) => { let x = n >>> 0; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0; return (x ^ (x >>> 16)) >>> 0; }, keyOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
  // GY1's numbers, for a warm-blooded animal of one kilogram: how many of itself it eats in a year, and how fast there can be more of it, a year. `lean`: how much faster they go when there's nothing than they come when there's plenty
  const PACE = { eats: 20, breeds: 1.5, lean: 1.6, power: -0.25, keen: 1.2 }, STEPS = 73;
  function open(web, o) {
    const T = web.things, ids = Object.keys(T), seed = (o && o.seed) || 1, P = Object.assign({}, PACE, web.pace || {}), at = {}, stands = {}, quick = {}, was = o && o.from; let year = was ? was.year : 0;
    const chance = (what, n) => mix((keyOf(what + '|' + seed) ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0) / 4294967296, bell = (what, n) => { let s = 0; for (let k = 0; k < 6; k++) s += chance(what + k, n); return (s - 3) * 1.414; };
    for (const id of ids) { const t = T[id]; at[id] = t.start !== undefined ? t.start : t.most ? t.most * 0.6 : t.nuts ? 0 : t.scarce; if (t.weighs) quick[id] = Math.pow(t.weighs / 1000, P.power); if (t.nuts) stands[id] = Array.from({ length: t.nuts.trees }, (_, k) => t.nuts.needs * chance('tree' + id + k, 0)); }
    if (was) for (const id of ids) { if (was.at[id] !== undefined) at[id] = was.at[id]; if (was.stands[id] && stands[id]) stands[id] = was.stands[id].slice(); }
    // GY4 (Isagi and others 1997; Satake and Iwasa 2000). Each has saved so many years' savings
    function spend(id) { const t = T[id].nuts, S = stands[id], n = S.length, sun = 1 + t.weather * bell('sun' + id, year), frost = chance('frost' + id, year) < t.frost, F = S.map((s) => Math.max(0, s + sun - t.needs)), all = F.reduce((a, b) => a + b, 0); let crop = 0;
      for (let k = 0; k < n; k++) { const set = frost ? 0 : Math.min(1, Math.pow((all - F[k]) / (n - 1), t.shy)); S[k] = Math.max(0, S[k] + sun - F[k] - t.cost * F[k] * set); crop += F[k] * set; } return crop / n; }
    function live(full) {
      const d = {}; for (const id of ids) d[id] = T[id].most ? T[id].grows * (T[id].most - at[id]) : T[id].nuts ? -T[id].rots * at[id] : 0;
      for (const id of ids) { const t = T[id]; if (!t.weighs) continue; const E = Object.keys(t.eats).map((f) => [f, t.eats[f] * Math.pow(Math.max(0, at[f] - (T[f].safe || 0)) / T[f].scarce, P.keen)]), sum = E.reduce((a, x) => a + x[1], 0) + (t.other ? t.other / Math.max(at[id], 1e-9) : 0), F = sum / (1 + sum);
        for (const [f, x] of E) if (x > 0) d[f] -= P.eats * quick[id] * at[id] * F * x / sum; full[id] += F / STEPS; d[id] += P.breeds * quick[id] * at[id] * (F >= 0.5 ? (2 * F - 1) * (t.room ? Math.max(0, 1 - at[id] / t.room) : 1) : P.lean * (2 * F - 1)); }
      for (const id of ids) at[id] = Math.max(T[id].nuts || (web.alone && T[id].weighs) ? 0 : T[id].scarce * 1e-4, at[id] + d[id] / STEPS);
    }
    function one() {
      const nuts = {}, full = {}; for (const id of ids) full[id] = 0; year++; let of = null;
      for (let k = 0; k < STEPS; k++) { const day = k * 5; for (const id of ids) if (T[id].nuts && T[id].falls >= day && T[id].falls < day + 5) { nuts[id] = spend(id); at[id] += nuts[id] * T[id].heaviest; } live(full); if (!of && day >= 213) of = Object.assign({}, at); }
      return { year, nuts, of, full };
    }
    return { year: one, run: (n) => Array.from({ length: n }, one), at, stands, save: () => ({ year, at: Object.assign({}, at), stands: Object.fromEntries(Object.keys(stands).map((k) => [k, stands[k].slice()])) }) };
  }
  const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length, like = (a, b) => { const x = mean(a), y = mean(b); let p = 0, q = 0, r = 0; a.forEach((v, i) => { p += (v - x) * (b[i] - y); q += (v - x) ** 2; r += (b[i] - y) ** 2; }); return q && r ? p / Math.sqrt(q * r) : 0; };
  const after = (a, b, lag) => like(a.slice(0, a.length - lag), b.slice(lag));
  // the first top that's nearly as good as the best: ten years over and over is like itself at twenty too
  function beat(x) { const top = []; for (let k = 2; k <= Math.min(30, x.length / 3); k++) { const v = after(x, x, k); if (v > 0.12 && v > after(x, x, k - 1) && v >= after(x, x, k + 1)) top.push([k, v]); } const best = Math.max(0, ...top.map((t) => t[1])); return (top.find((t) => t[1] >= best * 0.8) || [0])[0]; }
  // the plain view, for a game or a page: which fifth of its own years this one's in, 0 (hardly any) to 4 (everywhere). Nothing else leaves here
  function view(web, o) { const all = open(web, o).run((o.skip || 40) + o.years).slice(o.skip || 40), rank = (xs) => { const top = xs.slice().sort((a, b) => a - b); return xs.map((v) => Math.min(4, Math.floor(5 * top.indexOf(v) / xs.length))); }, out = all.map(() => ({ fell: {}, many: {} }));
    for (const id of Object.keys(web.things)) { const nuts = web.things[id].nuts; if (nuts) all.forEach((y, i) => { out[i].fell[id] = y.nuts[id] > 0.35; }); else rank(all.map((y) => y.of[id])).forEach((v, i) => { out[i].many[id] = v; }); } return out; }
// at(case) -> {ok, years: [{year, nuts, of, full}, ...]}
function at(c) {
  const thing = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), up = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0, or = (x, f) => x === undefined || f(x), share = (x) => up(x) && x <= 1, some = (x) => x === 0 || up(x); if (!thing(c)) return no('case');
  const W = c.web, T = thing(W) && W.things; if (!thing(T) || !Object.keys(T).length || Object.keys(T).length > 200 || !Object.values(T).every((t) => thing(t) && up(t.scarce) && or(t.start, some) && or(t.safe, some))) return no('things');
  for (const t of Object.values(T)) {
    if ([t.most, t.nuts, t.weighs].filter((x) => x !== undefined).length !== 1) return no('things'); if (t.most !== undefined && !(up(t.most) && up(t.grows))) return no('grows');
    if (t.nuts !== undefined) { const n = t.nuts; if (!thing(n) || !Number.isInteger(n.trees) || n.trees < 2 || n.trees > 5000 || ![n.needs, n.cost, n.shy].every(up) || !some(n.weather) || !(n.frost === 0 || share(n.frost)) || !up(t.heaviest) || !up(t.rots) || !(Number.isInteger(t.falls) && t.falls >= 0 && t.falls < 365)) return no('nuts'); }
    if (t.weighs !== undefined && !(up(t.weighs) && thing(t.eats) && Object.entries(t.eats).every(([f, x]) => Object.hasOwn(T, f) && share(x)) && or(t.other, up) && or(t.room, up))) return no('eats');
  }
  if (!Number.isInteger(c.seed) || c.seed < 1) return no('seed'); if (!Number.isInteger(c.years) || c.years < 1 || c.years > 200) return no('years'); return { ok: true, years: open(W, { seed: c.seed }).run(c.years) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, PACE, open, after, beat, view, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['good-year'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
