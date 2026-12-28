#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// one-place — a place too big to have at once, cut into pieces that are still one place.
//
//   node one-place.js at CASE.json   CASE {"across": pieces, "down": pieces, "side": squares, "asks": [["of", r, c], ["next", piece, "n" | "s" | "e" | "w"], ["reach", r, c, high, wide], ["join", {piece: [[r, c], ...]}], ["seams", [[whole map]], {piece: [[its own map]]}]]}
//
// EDGE: one-place does the counting for the cuts; it does NOT load, draw or save a piece, and it can't mend a world that was worked out a piece at a time, only show you where it breaks.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'one-place does the counting for the cuts; it does NOT load, draw or save a piece, and it can\'t mend a world that was worked out a piece at a time, only show you where it breaks.';
const HELP = 'one-place' + ' ' + VERSION + ' — a place too big to have at once, cut into pieces that are still one place.' + '\n\n  node one-place.js at CASE.json\n\nCASE   ' + '{"across": pieces, "down": pieces, "side": squares, "asks": [["of", r, c], ["next", piece, "n" | "s" | "e" | "w"], ["reach", r, c, high, wide], ["join", {piece: [[r, c], ...]}], ["seams", [[whole map]], {piece: [[its own map]]}]]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const whole = Number.isInteger, NEXT = { n: [-1, 0], s: [1, 0], e: [0, 1], w: [0, -1] }, MOST = 4000000;
// pieces({across, down, side}) -> p. So many pieces each way, each `side` squares on a side. Pieces are numbered a row at a time from 0
function pieces({ across: K, down: L = K, side: n }) {
  const at = (k) => [Math.floor(k / K), k % K], num = (i, j) => (i >= 0 && j >= 0 && i < L && j < K ? i * K + j : -1), slide = (t, dr, dc) => Object.assign({}, t, { r: t.r + dr, c: t.c + dc });
  const p = {
    across: K, down: L, side: n, many: K * L,
    // of(r, c) -> {k, r, c}: which piece a square of the whole is in, and where in it; null off the place       whole(k, r, c) -> [r, c] of the whole       next(k, way) -> the piece next door, or -1
    of(r, c) { const i = Math.floor(r / n), j = Math.floor(c / n), k = num(i, j); return k < 0 ? null : { k, r: r - i * n, c: c - j * n }; },
    whole(k, r, c) { const [i, j] = at(k); return [i * n + r, j * n + c]; }, next(k, way) { const [i, j] = at(k), [a, b] = NEXT[way]; return num(i + a, j + b); },
    // reach({r, c, high, wide}) -> [{k, r, c, high, wide, from: [r, c]}, ...]: a big thing cut up by the pieces it lies across, and which part of it each one has
    reach(t) {
      const out = [], r1 = Math.min(L * n, t.r + t.high), c1 = Math.min(K * n, t.c + t.wide);
      for (let i = Math.max(0, Math.floor(t.r / n)); i * n < r1; i++) for (let j = Math.max(0, Math.floor(t.c / n)); j * n < c1; j++) { const a = Math.max(t.r, i * n), b = Math.max(t.c, j * n), high = Math.min(r1, (i + 1) * n) - a, wide = Math.min(c1, (j + 1) * n) - b; if (high > 0 && wide > 0) out.push({ k: num(i, j), r: a - i * n, c: b - j * n, high, wide, from: [a - t.r, b - t.c] }); } return out;
    },
    // join({k: [{r, c, ...}, ...]}, move) -> what each piece saved, put together on the whole       part(things, k, move) -> the ones whose own spot is in piece k. move(thing, dr, dc) -> the thing, that much over; {r, c} is moved if you don't say
    join(saves, move) { const go = move || slide, out = []; for (const k of Object.keys(saves).map(Number).sort((a, b) => a - b)) { const [i, j] = at(k); for (const t of saves[k]) out.push(go(t, i * n, j * n)); } return out; },
    part(things, k, move) { const go = move || slide, [i, j] = at(k); return things.filter((t) => { const q = p.of(t.r, t.c); return q && q.k === k; }).map((t) => go(t, -i * n, -j * n)); },
    // seams(whole, piece, {every: 7, same}) -> {looked, wrong: [{k, r, c, whole, piece}]}. THE LAW: ask the whole or ask a piece, and the answer's the same. Every square along every cut is asked both ways, and one in `every` of the rest
    seams(ask, piece, { every = 7, same = Object.is } = {}) { const wrong = []; let looked = 0; for (let k = 0; k < K * L; k++) { const own = piece(k), [i, j] = at(k); for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { if (r && c && r < n - 1 && c < n - 1 && (r * n + c) % every) continue; looked++; const a = ask(i * n + r, j * n + c), b = own(r, c); if (!same(a, b)) wrong.push({ k, r, c, whole: a, piece: b }); } } return { looked, wrong }; },
  }; return p;
}
// at(case) -> {ok, says: [an answer for each ask]}
function at(c) {
  const thing = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), few = (x) => whole(x) && Math.abs(x) <= 1e6; if (!thing(c) || !Array.isArray(c.asks)) return no('case');
  if (![c.across, c.down, c.side].every((x) => few(x) && x > 0) || c.across * c.down * c.side * c.side > MOST) return no('size'); const p = pieces(c), high = c.down * c.side, wide = c.across * c.side, one = (k) => whole(k) && k >= 0 && k < p.many;
  const grid = (g, h, w) => Array.isArray(g) && g.length === h && g.every((r) => Array.isArray(r) && r.length === w), keyed = (o) => thing(o) && Object.keys(o).every((k) => String(+k) === k && one(+k));
  const DO = { of: (r, q) => [r, q].every(few) && { a: p.of(r, q) }, next: (k, way) => one(k) && Object.hasOwn(NEXT, way) && { a: p.next(k, way) }, reach: (r, q, h, w) => [r, q, h, w].every(few) && h > 0 && w > 0 && { a: p.reach({ r, c: q, high: h, wide: w }) },
    join: (s) => keyed(s) && Object.values(s).every((L) => Array.isArray(L) && L.every((t) => Array.isArray(t) && t.length === 2 && t.every(few))) && { a: p.join(s, ([r, q], dr, dc) => [r + dr, q + dc]) },
    seams: (g, own) => grid(g, high, wide) && keyed(own) && Object.keys(own).length === p.many && Object.values(own).every((o) => grid(o, c.side, c.side)) && { a: p.seams((r, q) => g[r][q], (k) => (r, q) => own[k][r][q], { every: 1 }) } };
  const says = []; for (const ask of c.asks) { const got = Array.isArray(ask) && Object.hasOwn(DO, ask[0]) && DO[ask[0]](...ask.slice(1)); if (!got) return no('ask'); says.push(got.a); } return { ok: true, says };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, pieces, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['one-place'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
