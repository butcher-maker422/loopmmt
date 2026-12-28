#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// where-it-ran — your ground after a brook has run across it for a thousand years.
//
//   node where-it-ran.js at CASE.json   CASE {"ground": [[whole number, ...], ...], "path": [[r, c, water], ...] downstream, "kinds": [[from this much water, how deep, how wide each side], ...], "rim", "bank", "flood"}
//
// EDGE: where-it-ran cuts a bed along a way you give it; it does NOT find where water goes, move the brook, or build anything up.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'where-it-ran cuts a bed along a way you give it; it does NOT find where water goes, move the brook, or build anything up.';
const HELP = 'where-it-ran' + ' ' + VERSION + ' — your ground after a brook has run across it for a thousand years.' + '\n\n  node where-it-ran.js at CASE.json\n\nCASE   ' + '{"ground": [[whole number, ...], ...], "path": [[r, c, water], ...] downstream, "kinds": [[from this much water, how deep, how wide each side], ...], "rim", "bank", "flood"}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const whole = Number.isInteger, ROUND = [[-1, 0, 2], [0, -1, 2], [0, 1, 2], [1, 0, 2], [-1, -1, 3], [-1, 1, 3], [1, -1, 3], [1, 1, 3]];      // a corner is half again as far as a side
// dig(ground, path, {kinds, rim, bank, flood}) -> {ground, bed: [[r, c], ...], flood: [[r, c, how far over the brook], ...], dug}
//   ground: rows of whole numbers. path: [[r, c, water], ...] downstream, each touching the last (a corner counts); `water` is anything that grows with how much runs there
//   kinds: [[from, deep, wide], ...] in order of `from`: the last whose `from` is at or under the water says how deep the bed is and how many squares of low land it's made each side
//   rim: how much higher than the water behind it a rim may stand and still be cut through; a higher one holds a pond. bank: the most the ground may rise in one square, going up from the brook. flood: how far over the brook the water gets in spring
function dig(ground, path, { kinds, rim = 0, bank, flood = 0 }) {
  const n = ground.length, m = ground[0].length, out = ground.map((row) => row.slice()), kind = (w) => kinds.filter((k) => k[0] <= w).pop() || kinds[0], floor = [], low0 = new Map(), mine = new Map(), inside = (r, c) => r >= 0 && c >= 0 && r < n && c < m;
  let low = Infinity, last = Infinity;      // the brook's own floor: it only goes down, but for a rim too high to cut, where it stands and starts again
  for (const [r, c, w = 1] of path) { const z = ground[r][c], deep = kind(w)[1]; const held = z > low + rim; low = held ? z : Math.min(low, z); last = held ? low - deep : Math.min(last, low - deep); floor.push(last); mine.set(r * m + c, last); }
  const lay = (r, c, z) => { const k = r * m + c; if (inside(r, c) && !(low0.get(k) <= z)) low0.set(k, z); };
  path.forEach(([r, c, w = 1], i) => { const wide = kind(w)[2]; for (let a = -wide; a <= wide; a++) for (let b = -wide; b <= wide; b++) if ((!a && !b) || a * a + b * b <= wide * wide + 1) lay(r + a, c + b, floor[i] + (a || b ? Math.min(flood, Math.max(Math.abs(a), Math.abs(b))) : 0)); });
  // the banks: from the brook out, the lowest first, nothing stands more than a bank's rise over the square beside it
  const wait = new Map(), put = (z, k) => { if (!wait.has(z)) wait.set(z, []); wait.get(z).push(k); }; let from = Infinity, to = -Infinity; for (const [k, z] of low0) { const r = Math.floor(k / m), c = k % m; if (z < out[r][c]) out[r][c] = z; put(out[r][c], k); from = Math.min(from, out[r][c]); } for (const row of ground) for (const z of row) to = Math.max(to, z);
  for (let z = from; z <= to; z++) for (const at of wait.get(z) || []) { const r = Math.floor(at / m), c = at % m; if (out[r][c] < z) continue; for (const [a, b, far] of ROUND) { const y = r + a, x = c + b, k = y * m + x; if (!inside(y, x)) continue; if (mine.has(k) && mine.get(k) >= out[y][x]) continue; const top = z + Math.ceil((bank * far) / 2); if (top < out[y][x]) { out[y][x] = top; put(top, k); } } }
  // what floods: out from the whole brook at once, so each square is asked about the stretch of it that's nearest
  const seen = new Set(mine.keys()), line = [...seen].map((k) => [k, out[Math.floor(k / m)][k % m]]), wet = []; for (let i = 0; i < line.length; i++) { const [q, z] = line[i], r = Math.floor(q / m), c = q % m; for (const [a, b] of ROUND) { const y = r + a, x = c + b, k = y * m + x; if (!inside(y, x) || seen.has(k)) continue; seen.add(k); const over = out[y][x] - z; if (over < 0 || over > flood) continue; wet.push([y, x, over]); line.push([k, z]); } }
  let dug = 0; ground.forEach((row, r) => row.forEach((z, c) => { dug += z - out[r][c]; })); return { ground: out, bed: [...mine.keys()].sort((a, b) => a - b).map((k) => [Math.floor(k / m), k % m]), flood: wet.sort((a, b) => a[0] - b[0] || a[1] - b[1]), dug };
}
// at(case) -> {ok, ground, bed, flood, dug}
function at(c) {
  const few = (x) => whole(x) && Math.abs(x) <= 1e6, some = (x) => few(x) && x >= 0; if (!c || typeof c !== 'object') return no('case'); const g = c.ground; if (!Array.isArray(g) || !g.length || g.length > 2000 || !Array.isArray(g[0]) || !g[0].length || g[0].length > 2000 || !g.every((row) => Array.isArray(row) && row.length === g[0].length && row.every(few))) return no('ground');
  if (!Array.isArray(c.kinds) || !c.kinds.length || !c.kinds.every((k, i) => Array.isArray(k) && k.length === 3 && k.every(some) && k[2] <= 100 && (!i || k[0] > c.kinds[i - 1][0])) || !some(c.rim) || !some(c.flood) || !(some(c.bank) && c.bank > 0)) return no('law');
  if (!Array.isArray(c.path) || !c.path.length || !c.path.every((p, i) => Array.isArray(p) && p.length === 3 && p.every(few) && p[0] >= 0 && p[1] >= 0 && p[0] < g.length && p[1] < g[0].length && (!i || Math.max(Math.abs(p[0] - c.path[i - 1][0]), Math.abs(p[1] - c.path[i - 1][1])) === 1))) return no('path'); return Object.assign({ ok: true }, dig(g, c.path, c));
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, dig, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['where-it-ran'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
