#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// look-from — where anything in a 3D world falls in the picture, from an eye you put anywhere.
//
//   node look-from.js at CASE.json   CASE {"eye": [x, y, z], "yaw", "pitch" in radians, "fov" in degrees, "near", "far", "width", "height", "asks": [["point", p], ["line", a, b], ["shape", [p, ...]], ["matrix"]]}
//
// EDGE: look-from says where things fall and cuts off what's out of sight; it does NOT draw, sort what's in front, or move the eye.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'look-from says where things fall and cuts off what\'s out of sight; it does NOT draw, sort what\'s in front, or move the eye.';
const HELP = 'look-from' + ' ' + VERSION + ' — where anything in a 3D world falls in the picture, from an eye you put anywhere.' + '\n\n  node look-from.js at CASE.json\n\nCASE   ' + '{"eye": [x, y, z], "yaw", "pitch" in radians, "fov" in degrees, "near", "far", "width", "height", "asks": [["point", p], ["line", a, b], ["shape", [p, ...]], ["matrix"]]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], cut = (a, b, sa, sb) => a.map((x, i) => x + (b[i] - x) * (sa / (sa - sb)));
// camera({eye, yaw, pitch, or `target` in place of both, fov: 50, near: 0.1, far: null, width: 800, height: 600}) -> c. y is up. yaw 0 looks along -z and grows to the right; pitch 0 is level and grows upward, in radians. fov: how much is seen from top to bottom, in degrees
function camera(o) {
  const { eye, fov = 50, near = 0.1, far = null, width: w = 800, height: h = 600 } = o; let { yaw = 0, pitch = 0 } = o; if (o.target) { const d = sub(o.target, eye), flat = Math.hypot(d[0], d[2]); yaw = flat ? Math.atan2(d[0], -d[2]) : yaw; pitch = Math.atan2(d[1], flat); }
  const front = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], right = [Math.cos(yaw), 0, Math.sin(yaw)], up = cross(right, front), back = front.map((x) => -x), focal = (h / 2) / Math.tan((fov * Math.PI) / 360);
  const view = (p) => { const d = sub(p, eye); return [dot(d, right), dot(d, up), dot(d, back)]; }, screen = (v) => { const k = focal / -v[2]; return [w / 2 + v[0] * k, h / 2 - v[1] * k, -v[2]]; };
  const planes = [[[0, 0, -1], -near], [[-focal, 0, -w / 2], 0], [[focal, 0, -w / 2], 0], [[0, -focal, -h / 2], 0], [[0, focal, -h / 2], 0]]; if (far !== null) planes.push([[0, 0, 1], far]); const over = (P, v) => dot(P[0], v) + P[1];
  return {
    front, right, up, view,
    // point(p) -> [x, y, how far in front], x and y in dots from the top left; null when it's nearer than `near` or behind you. Off to a side, it's outside 0 to width and you can see that for yourself
    point(p) { const v = view(p); return -v[2] < near ? null : screen(v); },
    // line(a, b) -> [[x, y, far], [x, y, far]], cut to what's in the picture; null when none of it is
    line(p, q) { let a = view(p), b = view(q); for (const P of planes) { const sa = over(P, a), sb = over(P, b); if (sa < 0 && sb < 0) return null; if (sa < 0) a = cut(a, b, sa, sb); else if (sb < 0) b = cut(a, b, sa, sb); } return [screen(a), screen(b)]; },
    // shape([p, ...]) -> [[x, y, far], ...]: what can be seen of a flat shape with no dents in it; [] when none can. Cut it up in the world and not on the screen, and its corners stay where they belong
    shape(points) { let ring = points.map(view); for (const P of planes) { const kept = []; ring.forEach((now, i) => { const was = ring[(i + ring.length - 1) % ring.length], sn = over(P, now), sw = over(P, was); if (sn >= 0) { if (sw < 0) kept.push(cut(was, now, sw, sn)); kept.push(now); } else if (sw >= 0) kept.push(cut(was, now, sw, sn)); }); ring = kept; } return ring.map(screen); },
    // matrix() -> sixteen numbers, column by column, for a graphics card: across and up come out -1 to 1, and depth -1 at near and 1 at far. It wants a far
    matrix() { if (far === null) throw new Error('a graphics card wants to know how far you can see'); const t = [right, up, back].map((r) => -dot(r, eye)), sx = (2 * focal) / w, sy = (2 * focal) / h, A = -(far + near) / (far - near), B = (-2 * far * near) / (far - near), out = []; for (let c = 0; c < 4; c++) { const [X, Y, Z] = c < 3 ? [right[c], up[c], back[c]] : t; out.push(X * sx, Y * sy, Z * A + (c === 3 ? B : 0), -Z); } return out; },
  };
}
// at(case) -> {ok, says: [an answer for each ask]}, to six places. A shape's corners start from the leftmost, then the topmost
function at(c) {
  const spot = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e6), num = (x) => Number.isFinite(x); if (!c || typeof c !== 'object' || !Array.isArray(c.asks)) return no('case'); if (!spot(c.eye) || !num(c.yaw) || !num(c.pitch) || Math.abs(c.pitch) > Math.PI / 2) return no('eye');
  if (!(num(c.fov) && c.fov > 0 && c.fov < 180) || !(num(c.near) && c.near > 0) || !(num(c.far) && c.far > c.near) || ![c.width, c.height].every((x) => Number.isInteger(x) && x > 0)) return no('picture');
  const C = camera(c), six = (x) => Math.round(x * 1e6) / 1e6 + 0, row = (p) => p && p.map(six), says = [], first = (ring) => { const i = ring.reduce((best, p, k) => (p[0] < ring[best][0] || (p[0] === ring[best][0] && p[1] < ring[best][1]) ? k : best), 0); return [...ring.slice(i), ...ring.slice(0, i)]; };
  const DO = { point: (p) => spot(p) && { a: row(C.point(p)) }, line: (p, q) => spot(p) && spot(q) && { a: ((l) => l && l.map(row))(C.line(p, q)) }, shape: (ps) => Array.isArray(ps) && ps.length > 2 && ps.every(spot) && { a: ((r) => (r.length ? first(r) : r))(C.shape(ps).map(row)) }, matrix: () => ({ a: C.matrix().map(six) }) };
  for (const ask of c.asks) { const got = Array.isArray(ask) && Object.hasOwn(DO, ask[0]) && DO[ask[0]](...ask.slice(1)); if (!got) return no('ask'); says.push(got.a); } return { ok: true, says };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, camera, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['look-from'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
