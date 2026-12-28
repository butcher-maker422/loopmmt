#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// coming-by — when somebody whose world is bigger than your map comes by, which edge they come in over, how long they stay, and where they leave.
//
//   node coming-by.js at CASE.json   CASE {"side": 8, "closed": [cells nobody can step on], "shut": "s" or left out, "km2": 0.01, "one": {"range": 10, "density": 0.8, "together": 1}, "boost": 1 or left out, "stay": 600, "key": 7, "visits": 5}
//
// EDGE: coming-by says when and where; it does NOT move anybody across the map, and it doesn't know what a moose is.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'coming-by says when and where; it does NOT move anybody across the map, and it doesn\'t know what a moose is.';
const HELP = 'coming-by' + ' ' + VERSION + ' — when somebody whose world is bigger than your map comes by, which edge they come in over, how long they stay, and where they leave.' + '\n\n  node coming-by.js at CASE.json\n\nCASE   ' + '{"side": 8, "closed": [cells nobody can step on], "shut": "s" or left out, "km2": 0.01, "one": {"range": 10, "density": 0.8, "together": 1}, "boost": 1 or left out, "stay": 600, "key": 7, "visits": 5}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const SIDES = ['n', 'e', 's', 'w'], MOST = 100000, num = (x) => typeof x === 'number' && Number.isFinite(x), whole = (x) => Number.isInteger(x) && x >= 0;
const mix = (n) => { let x = n >>> 0; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0; return (x ^ (x >>> 16)) >>> 0; };
const deal = (key, turn, what, n) => mix((key ^ Math.imul(turn * 8 + what + 1, 0x9e3779b1)) >>> 0) % n;
// passes(one, km2) -> whether it only passes through: it roams over more ground than there is here
const passes = (one, km2) => one.range > km2;
// share(one, km2, boost) -> the part of the time there'd be one here, 0 to 1: how many there are to a square kilometer, times how many go together, times the ground
const share = (one, km2, boost = 1) => Math.min(1, one.density * one.together * km2 * boost);
// away(part, stay) -> how long it's gone between two visits that last `stay`, so that part comes out; null when there's none to come
const away = (part, stay) => (part <= 0 ? null : Math.max(1, Math.round(stay * (1 - part) / part)));
// length(n, key, turn) -> that long, give or take three in ten; always the same for the same key and turn
const length = (n, key, turn) => Math.max(1, Math.floor(n * (70 + deal(key, turn, 0, 61)) / 100));
// ways(side, closed, shut) -> for north, east, south and west, the edge cells somebody can step on. Cells are counted along the rows from the top left
function ways(side, closed, shut) {
  const at = [(i) => i, (i) => i * side + side - 1, (i) => (side - 1) * side + i, (i) => i * side];
  return at.map((f, s) => (SIDES[s] === shut ? [] : Array.from({ length: side }, (_, i) => f(i)).filter((c) => !closed.has(c))));
}
// door(all, key, turn, by) -> {side, cell} to come in by, or, given the side it came in by, to go out by: across from there if it can. null when there's no way
function door(all, key, turn, by) {
  const came = SIDES.indexOf(by), first = came < 0 ? deal(key, turn, 1, 4) : 0, left = deal(key, turn, 2, 2) ? 1 : 3;
  const order = came < 0 ? [0, 1, 2, 3].map((i) => (i + first) % 4) : [(came + 2) % 4, (came + left) % 4, (came + 4 - left) % 4, came];
  const s = order.find((i) => all[i].length); return s === undefined ? null : { side: SIDES[s], cell: all[s][deal(key, turn, 3, all[s].length)] };
}
// at(case) -> {ok, through, share, gap, visits: [{from, until, in, out}]}
function at(c) {
  if (c === null || typeof c !== 'object' || Array.isArray(c)) return no('case'); const o = c.one, boost = c.boost === undefined ? 1 : c.boost, closed = c.closed === undefined ? [] : c.closed;
  if (!whole(c.side) || c.side < 1 || c.side > 10000 || !Array.isArray(closed) || !closed.every(whole) || (c.shut !== undefined && !SIDES.includes(c.shut))) return no('map'); if (!num(c.km2) || c.km2 <= 0) return no('land');
  if (o === null || typeof o !== 'object' || !['range', 'density', 'together'].every((k) => num(o[k]) && o[k] >= 0)) return no('one'); if (!num(boost) || boost < 0) return no('boost');
  if (!whole(c.stay) || c.stay < 1 || !whole(c.key) || !whole(c.visits)) return no('visits'); if (c.visits > MOST) return no('too-many');
  const through = passes(o, c.km2), part = share(o, c.km2, boost), gap = away(part, c.stay), all = ways(c.side, new Set(closed), c.shut), visits = []; let t = 0;
  if (through && gap !== null && all.some((a) => a.length)) for (let i = 0; i < c.visits; i++) { const from = t + length(gap, c.key, 2 * i), until = from + length(c.stay, c.key, 2 * i + 1), inn = door(all, c.key, 2 * i), out = door(all, c.key, 2 * i + 1, inn.side); visits.push({ from, until, in: inn, out }); t = until; }
  return { ok: true, through, share: part, gap, visits };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, passes, share, away, length, ways, door, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['coming-by'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
