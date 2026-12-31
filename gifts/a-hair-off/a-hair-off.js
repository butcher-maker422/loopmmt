#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// a-hair-off — how far off each thing should be, so that a lot of things don't look stamped: a turn, a lean, a shift, a size and a shade, each too small to point at. It comes from the thing's own name, so a thing is
// off the same way every time anybody looks, on any machine, and nothing is saved. For photos on a page, trees in a game, cards on a table, stones in a wall.
//
//   node a-hair-off.js at CASE.json   CASE {"row": {"turn": 1.2, "lean": 0, "shift": 0, "size": 0, "shade": 0, "few": 1000}, "keys": ["a", "b", ...], "one": "home" or left out}
//
// row says the most a thing may be off: turn and lean in degrees, shift in your own units, size in per cent, shade in steps of 255. `few`: how many in a thousand are off at all. Most things land nearer the middle than the edge.
// EDGE: a-hair-off says how far off, and never what to leave straight: it does NOT know what a person has to read, aim at or be judged by, and that's yours to keep out of it.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', MOST = 100000;
const EDGE = 'a-hair-off says how far off, and never what to leave straight: it does NOT know what a person has to read, aim at or be judged by, and that\'s yours to keep out of it.';
const HELP = 'a-hair-off ' + VERSION + ' — small departures that keep a lot of things from looking stamped.\n\n  node a-hair-off.js at CASE.json\n\nCASE   {"row": {"turn", "lean", "shift", "size", "shade", "few"}, "keys": ["a", "b", ...], "one": "home"}\nEXIT   0 answered as JSON on stdout: hairs, and one if it was asked for · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law }), LIMIT = { turn: 180, lean: 45, shift: 1e6, size: 90, shade: 255, few: 1000 };

// mix(s) -> 32 bits of a string, stirred, the same in every engine
function mix(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return (h ^ (h >>> 16)) >>> 0; }
const u = (key, part) => mix(part + '|' + key) / 4294967296;
// most sit near nothing and few near the edge, as things do that somebody meant to set straight
const off = (key, part, most) => (most ? (u(key, part + ' a') + u(key, part + ' b') - 1) * most : 0);
function hair(row, key) {
  const none = { turn: 0, lean: 0, toward: 0, shift: [0, 0], size: 1, shade: 0 }; if (!row || (row.few !== undefined && u(key, 'few') * 1000 >= row.few)) return none; const k = String(key), way = u(k, 'way') * Math.PI * 2, far = Math.abs(off(k, 'shift', row.shift));
  return { turn: off(k, 'turn', row.turn), lean: Math.abs(off(k, 'lean', row.lean)), toward: u(k, 'toward') * 360, shift: [far * Math.cos(way), far * Math.sin(way)], size: 1 + off(k, 'size', row.size) / 100, shade: Math.round(off(k, 'shade', row.shade)) };
}
function set(pts, foot, h) {
  const T = h.turn * Math.PI / 180, c = Math.cos(T) * h.size, s = Math.sin(T) * h.size, L = Math.tan(h.lean * Math.PI / 180), W = h.toward * Math.PI / 180, lx = L * Math.cos(W), lz = L * Math.sin(W);
  return pts.map(([x, y, z]) => { const a = x - foot[0], b = z - foot[2], up = (y - foot[1]) * h.size; return [foot[0] + h.shift[0] + a * c - b * s + up * lx, foot[1] + up, foot[2] + h.shift[1] + a * s + b * c + up * lz]; });
}
const tint = (rgb, h) => (h.shade ? rgb.map((v) => Math.max(0, Math.min(255, v + h.shade))) : rgb);
const css = (h) => 'rotate(' + h.turn.toFixed(2) + 'deg)';
const one = (keys, salt) => keys.reduce((best, k) => (best === null || u(k, 'one ' + salt) > u(best, 'one ' + salt) ? k : best), null);
function drift(row, key, t) { const [a, b] = row.every, p = a + (b - a) * u(key, 'every'), q = p * 1.618034, at = u(key, 'start') * 1000; return 0.62 * Math.sin((t + at) * 2 * Math.PI / p) + 0.38 * Math.sin((t + at) * 2 * Math.PI / q); }
// at(case) -> {ok, hairs, one}: the same thing for a list of keys, with every refusal said
function at(c) {
  if (c === null || typeof c !== 'object' || Array.isArray(c) || c.row === null || typeof c.row !== 'object' || !Array.isArray(c.keys)) return no('case');
  if (c.keys.length > MOST) return no('too-many'); if (c.keys.some((k) => typeof k !== 'string' || !k)) return no('key'); if (c.one !== undefined && typeof c.one !== 'string') return no('one');
  for (const [k, v] of Object.entries(c.row)) if (!(k in LIMIT) || typeof v !== 'number' || !(v >= 0 && v <= LIMIT[k])) return no('row');
  return Object.assign({ ok: true, hairs: c.keys.map((k) => hair(c.row, k)) }, c.one === undefined ? {} : { one: one(c.keys, c.one) });
}
function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, hair, set, tint, css, one, drift, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['a-hair-off'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
