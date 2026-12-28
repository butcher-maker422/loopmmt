#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// nothing-lost — where the nitrogen and the phosphorus in a place go, year after year, with the books kept.
//
//   node nothing-lost.js at CASE.json   CASE {"places": {id: {"n", "p", "needs"?}}, "breath"?: {id: {"o", "full", "mixes"}}, "moves": [{"does": "grows" | "eats" | "goes" | "comes" | "lost", ...}], "years": n}
//
// EDGE: nothing-lost moves what you put in along the ways you list; it does NOT know how fast a real plant grows, or what you left off the list.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'nothing-lost moves what you put in along the ways you list; it does NOT know how fast a real plant grows, or what you left off the list.';
const HELP = 'nothing-lost' + ' ' + VERSION + ' — where the nitrogen and the phosphorus in a place go, year after year, with the books kept.' + '\n\n  node nothing-lost.js at CASE.json\n\nCASE   ' + '{"places": {id: {"n", "p", "needs"?}}, "breath"?: {id: {"o", "full", "mixes"}}, "moves": [{"does": "grows" | "eats" | "goes" | "comes" | "lost", ...}], "years": n}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const STEP = 1 / 1460, MOST = 200, num = (x) => typeof x === 'number' && Number.isFinite(x), thing = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), up = (x) => num(x) && x >= 0;      // a step is six hours
// open(world) -> S. A world is PLACES the stuff can be and MOVES that carry it:
//   {does: 'grows', who, from, fast, half: {n, p}, crowds?}      a plant takes loose stuff up as fast as the scarcer of the two lets it. crowds: so much of it that it stands in its own light
//   {does: 'eats', who, of, fast, half, keeps, leaves: [[place, share], ...], room?}      it keeps a share, in its own proportions, and leaves the rest where it says
//   {does: 'goes', of, to, share, only?: 'n' | 'p', uses?: {of: breath, each}, under?: {of: breath, least}}      a share of it a year, by itself: falls, rots, washes, sinks. uses: rotting takes breath. under: only when there's little breath left
//   {does: 'comes', to, n, p}      so much a year from outside      {does: 'lost', of, share, only?}      out of this world, and on the books
// `needs`, on anything alive: how much n it has to one of p.     S.run(years) -> S     S.at {id: {n, p}}     S.breath {id}     S.through {id: {n, p}}: all that ever went into it     S.books() -> {in, out, here, off}
function open(world) {
  const at = {}, breath = {}, through = {}, put = { n: 0, p: 0 }, gone = { n: 0, p: 0 }, P = world.places;
  for (const id of Object.keys(P)) { at[id] = { n: P[id].n, p: P[id].p }; through[id] = { n: 0, p: 0 }; } for (const id of Object.keys(world.breath || {})) breath[id] = world.breath[id].o;
  const total = () => Object.values(at).reduce((a, b) => ({ n: a.n + b.n, p: a.p + b.p }), { n: 0, p: 0 }), start = total();
  // the only way out of a place, and nobody takes what isn't there
  const take = (from, n, p) => { const B = at[from], a = Math.max(0, Math.min(B.n, n)), b = Math.max(0, Math.min(B.p, p)); B.n -= a; B.p -= b; return { n: a, p: b }; };
  const give = (to, g) => { at[to].n += g.n; at[to].p += g.p; through[to].n += g.n; through[to].p += g.p; };
  function move(m) {
    if (m.does === 'comes') { const g = { n: m.n * STEP, p: m.p * STEP }; put.n += g.n; put.p += g.p; give(m.to, g); return; }
    if (m.does === 'grows') { const F = at[m.from], W = at[m.who], r = P[m.who].needs, light = m.crowds ? Math.max(0, 1 - W.n / m.crowds) : 1, can = Math.min(F.n / (F.n + m.half.n), F.p / (F.p + m.half.p)), n = Math.min(m.fast * W.n * can * light * STEP, F.n, F.p * r); give(m.who, take(m.from, n, n / r)); return; }
    const B = at[m.of];
    if (m.does === 'eats') {
      const W = at[m.who], r = P[m.who].needs, want = m.fast * W.n * B.n / (B.n + m.half) * (m.room ? Math.max(0, 1 - W.n / m.room) : 1) * STEP, got = take(m.of, want, B.n > 0 ? want * B.p / B.n : 0), n = Math.min(m.keeps * got.n, m.keeps * got.p * r), kept = { n, p: n / r };
      give(m.who, kept); for (const [to, s] of m.leaves) give(to, { n: (got.n - kept.n) * s, p: (got.p - kept.p) * s }); return;
    }
    if (m.under && breath[m.under.of] >= m.under.least) return;
    const k = m.share * STEP * (m.uses ? Math.min(1, breath[m.uses.of] / (world.breath[m.uses.of].full * 0.05)) : 1), g = take(m.of, m.only === 'p' ? 0 : B.n * k, m.only === 'n' ? 0 : B.p * k); if (m.uses) breath[m.uses.of] = Math.max(0, breath[m.uses.of] - g.n * m.uses.each);
    if (m.does === 'lost') { gone.n += g.n; gone.p += g.p; } else give(m.to, g);
  }
  const S = { at, breath, through,
    run(years) { for (let i = Math.round(years / STEP); i > 0; i--) { world.moves.forEach(move); for (const id of Object.keys(breath)) { const A = world.breath[id]; breath[id] += (A.full - breath[id]) * Math.min(1, A.mixes * STEP); } } return S; },
    books() { const here = total(); return { in: { ...put }, out: { ...gone }, here, off: Math.max(...['n', 'p'].map((k) => Math.abs(start[k] + put[k] - gone[k] - here[k]) / Math.max(1e-9, start[k] + put[k]))) }; } };
  return S;
}
// faults(world) -> the first law it breaks, or null
function faults(w) {
  if (!thing(w)) return 'case'; if (!thing(w.places) || !Object.keys(w.places).length || !Object.values(w.places).every((q) => thing(q) && up(q.n) && up(q.p) && (q.needs === undefined || (num(q.needs) && q.needs > 0)))) return 'places';
  const air = w.breath === undefined ? {} : w.breath; if (!thing(air) || !Object.values(air).every((a) => thing(a) && up(a.o) && num(a.full) && a.full > 0 && up(a.mixes))) return 'breath'; if (!Array.isArray(w.moves) || !w.moves.every(thing)) return 'moves';
  const is = (id) => Object.hasOwn(w.places, id), breathes = (u, k) => u === undefined || (thing(u) && Object.hasOwn(air, u.of) && up(u[k]));
  for (const m of w.moves) {
    if (!['grows', 'eats', 'goes', 'comes', 'lost'].includes(m.does)) return 'no-such-move'; const ends = { grows: [m.who, m.from], eats: [m.who, m.of], goes: [m.of, m.to], comes: [m.to], lost: [m.of] }[m.does]; if (!ends.every(is)) return 'nowhere';
    if ((m.does === 'grows' || m.does === 'eats') && w.places[m.who].needs === undefined) return 'made-of-what';
    if (m.does === 'grows' && !(up(m.fast) && thing(m.half) && [m.half.n, m.half.p].every((x) => num(x) && x > 0) && (m.crowds === undefined || (num(m.crowds) && m.crowds > 0)))) return 'grows';
    if (m.does === 'eats') { if (!(up(m.fast) && num(m.half) && m.half > 0 && num(m.keeps) && m.keeps > 0 && m.keeps < 1 && Array.isArray(m.leaves) && m.leaves.every((l) => Array.isArray(l) && l.length === 2 && up(l[1])) && (m.room === undefined || (num(m.room) && m.room > 0)))) return 'eats'; if (!m.leaves.every(([to]) => is(to))) return 'nowhere'; if (Math.abs(m.leaves.reduce((a, l) => a + l[1], 0) - 1) > 1e-9) return 'leaves'; }
    if ((m.does === 'goes' || m.does === 'lost') && !(up(m.share) && (m.only === undefined || m.only === 'n' || m.only === 'p') && breathes(m.uses, 'each') && breathes(m.under, 'least'))) return 'share'; if (m.does === 'comes' && !(up(m.n) && up(m.p))) return 'comes';
  }
  return Object.keys(w.places).some((id) => w.places[id].needs !== undefined && !w.moves.some((m) => m.of === id)) ? 'never-dies' : null;      // everything alive ends up somewhere
}
// at(case) -> {ok, at, breath, in, out, balanced: are the books out by less than a billionth}
function at(c) { const wrong = faults(c); if (wrong) return no(wrong); if (!up(c.years) || c.years > MOST) return no('years'); const S = open(c).run(c.years), b = S.books(); return { ok: true, at: S.at, breath: S.breath, in: b.in, out: b.out, balanced: b.off < 1e-9 }; }

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, open, faults, STEP, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['nothing-lost'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
