#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// little-picture — a small picture of a 3D place, sun and shadows and all, with no graphics card.
//
//   node little-picture.js at CASE.json   CASE {"faces": [{"pts": [[x, y, z], ...], "rgb": [r, g, b], "layer"}], "w", "h", "turn", "down" in degrees, "sun": [x, y, z], "sky": [r, g, b] or null, "over", "dim"}
//
// EDGE: little-picture makes one still picture of flat faces; it does NOT bend light, mix see-through things, move, or write a file.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'little-picture makes one still picture of flat faces; it does NOT bend light, mix see-through things, move, or write a file.';
const HELP = 'little-picture' + ' ' + VERSION + ' — a small picture of a 3D place, sun and shadows and all, with no graphics card.' + '\n\n  node little-picture.js at CASE.json\n\nCASE   ' + '{"faces": [{"pts": [[x, y, z], ...], "rgb": [r, g, b], "layer"}], "w", "h", "turn", "down" in degrees, "sun": [x, y, z], "sky": [r, g, b] or null, "over", "dim"}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const NEAR = 1e-7, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
// the faces as they lie looking along one line from very far off: across, up, and `near` toward whoever's looking. Put in boxes, so a spot is only asked of the faces that are about there
function seen(faces, near, right, up) {
  const n = Math.max(1, Math.min(200, Math.ceil(Math.sqrt(faces.length)))), all = []; let box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of faces) {
    const q = f.pts.map((p) => [dot(p, right), dot(p, up)]), b = [Math.min(...q.map((x) => x[0])), Math.min(...q.map((x) => x[1])), Math.max(...q.map((x) => x[0])), Math.max(...q.map((x) => x[1]))]; box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]; const tip = dot(f.n, near); if (Math.abs(tip) < 1e-9) continue;
    const flat = dot(f.n, f.pts[0]), a = dot(f.n, right), c = dot(f.n, up); all.push({ f, i: f.i, layer: f.layer, b, depth: (u, v) => (flat - u * a - v * c) / tip, has(u, v) { let more = false, less = false; for (let i = 0; i < q.length; i++) { const p = q[i], r = q[(i + 1) % q.length], s = (r[0] - p[0]) * (v - p[1]) - (r[1] - p[1]) * (u - p[0]); if (s > 0) more = true; else if (s < 0) less = true; } return !(more && less); } });
  }
  const W = (box[2] - box[0]) / n || 1, H = (box[3] - box[1]) / n || 1, col = (u) => Math.max(0, Math.min(n - 1, Math.floor((u - box[0]) / W))), row = (v) => Math.max(0, Math.min(n - 1, Math.floor((v - box[1]) / H))), cells = Array.from({ length: n * n }, () => []); for (const x of all) for (let r = row(x.b[1]); r <= row(x.b[3]); r++) for (let c = col(x.b[0]); c <= col(x.b[2]); c++) cells[r * n + c].push(x);
  return { box, about: (u, v) => (u < box[0] || v < box[1] || u > box[2] || v > box[3] ? [] : cells[row(v) * n + col(u)]) };
}
const ways = (near) => { const n = unit(near), up = Math.abs(n[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], right = unit(cross(up, n)); return [n, right, cross(n, right)]; };
// photo(faces, {w: 96, h: 72, turn: 45, down: 50, sun: [1, 2, 0.5], sky: null, over: 2, dim: 0.6}) -> {w, h, rgba: Uint8ClampedArray}
//   faces: [{pts: [[x, y, z], ...], flat and with no dents, rgb: [r, g, b], layer: 0}], y up. `layer`: of two lying in the same place the higher shows, and of two the same the later
//   turn, down: which way you look and how steeply, in degrees. It's seen from very far off, so what's near is no bigger. All of it fits. sun: the way to the sun. sky: a color, or null for see-through. over: each dot is made of over by over. dim: how bright a thing is where the sun doesn't reach, 0 to 1
function photo(faces, { w = 96, h = 72, turn = 45, down = 50, sun = [1, 2, 0.5], sky = null, over = 2, dim = 0.6 } = {}) {
  const T = (turn * Math.PI) / 180, D = (down * Math.PI) / 180, near = [Math.sin(T) * Math.cos(D), Math.sin(D), Math.cos(T) * Math.cos(D)], right = [Math.cos(T), 0, -Math.sin(T)], up = cross(near, right), [toSun, sx, sy] = ways(sun), rgba = new Uint8ClampedArray(w * h * 4);
  const F = faces.map((f, i) => { const n = [0, 0, 0]; f.pts.forEach((p, k) => { const q = f.pts[(k + 1) % f.pts.length], c = cross(p, q); n[0] += c[0]; n[1] += c[1]; n[2] += c[2]; }); return { pts: f.pts, n: unit(n), rgb: f.rgb, layer: f.layer || 0, i }; }).filter((f) => dot(f.n, f.n) > 0.5);
  const view = seen(F, near, right, up), light = seen(F, toSun, sx, sy), box = view.box, k = Math.min((w - 2) / (box[2] - box[0] || 1e-9), (h - 2) / (box[3] - box[1] || 1e-9)), mu = (box[0] + box[2]) / 2, mv = (box[1] + box[3]) / 2;
  const shade = (p, own) => { const u = dot(p, sx), v = dot(p, sy), d = dot(p, toSun); return light.about(u, v).some((x) => x.f !== own.f && x.depth(u, v) > d + 1e-5 && x.has(u, v)); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sum = [0, 0, 0, 0]; for (let j = 0; j < over; j++) for (let i = 0; i < over; i++) {
      const u = mu + (x + (i + 0.5) / over - w / 2) / k, v = mv - (y + (j + 0.5) / over - h / 2) / k; let best = null, d = -Infinity;
      for (const f of view.about(u, v)) if (f.depth(u, v) > d - NEAR && f.has(u, v)) { const e = f.depth(u, v); if (best && e < d + NEAR && !((f.layer - best.layer || f.i - best.i) > 0)) continue; best = f; d = e; }
      let c = sky; if (best) { const f = best, front = dot(f.f.n, near) > 0 ? 1 : -1, side = front * dot(f.f.n, toSun), p = [0, 1, 2].map((a) => u * right[a] + v * up[a] + d * near[a]); const lit = side > 0 && !shade(p, f); c = f.f.rgb.map((q) => Math.round(q * (dim + (1 - dim) * (lit ? side : 0)))); }
      if (c) { sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]; sum[3]++; } }
    const at = (y * w + x) * 4, m = sum[3]; if (m) { for (let a = 0; a < 3; a++) rgba[at + a] = Math.floor((2 * sum[a] + m) / (2 * m)); rgba[at + 3] = Math.floor((255 * m) / (over * over)); } }
  return { w, h, rgba };
}
// at(case) -> {ok, w, h, dots: [[r, g, b, a], ...]}, a row at a time from the top left
function at(c) {
  if (!c || typeof c !== 'object') return no('case'); const num = (x) => Number.isFinite(x) && Math.abs(x) <= 1e6, spot = (p) => Array.isArray(p) && p.length === 3 && p.every(num), color = (q) => Array.isArray(q) && q.length === 3 && q.every((x) => Number.isInteger(x) && x >= 0 && x <= 255), size = (x) => Number.isInteger(x) && x > 2 && x <= 2000;
  if (!Array.isArray(c.faces) || !c.faces.length || !c.faces.every((f) => f && Array.isArray(f.pts) && f.pts.length > 2 && f.pts.every(spot) && color(f.rgb) && (f.layer === undefined || num(f.layer)))) return no('faces'); if (!size(c.w) || !size(c.h) || !(Number.isInteger(c.over) && c.over > 0 && c.over <= 8)) return no('size');
  if (!num(c.turn) || !(num(c.down) && c.down > 0 && c.down <= 90) || !spot(c.sun) || !(Math.hypot(...c.sun) > 0) || !(c.sky === null || color(c.sky)) || !(num(c.dim) && c.dim >= 0 && c.dim <= 1)) return no('look'); const p = photo(c.faces, c); return { ok: true, w: p.w, h: p.h, dots: Array.from({ length: p.w * p.h }, (_, i) => [...p.rgba.slice(i * 4, i * 4 + 4)]) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, photo, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['little-picture'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
