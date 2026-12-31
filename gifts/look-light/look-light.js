#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* look-light.js — the light stage: an iso-picture relit by the sun, in integers.

   WHY THIS EXISTS. The Plat's look is a chain of pure stages (form, light, weather, air, tone). iso-sink draws form:
   each face a fixed share of its colour. Nothing lit the lot, so the porch could not show the day going by. This
   stage takes iso-sink's picture (or porch's frame of it), the view's turn and the sun as sun-table writes it, and
   relights every face: direct light by the angle between the face and the sun, sky light by how high the sun is,
   warmer near the horizon, cooler after dark. Integers all the way, so a photograph re-makes exactly anywhere.

   THE PICTURE. One header with a whole-number viewBox, cell groups, polygons with whole-number points and a hex fill,
   the close; nothing else (the iso-picture grammar porch reads). The answer is the same lines with each fill relit.

   THE FACE. iso-sink's faces are fixed shapes on its 2:1 grid (X = (x - y) * 8, Y = (x + y) * 4 - z * 8):
     top    first edge (+8, +4), second edge (-8, +4)
     left   first edge (+8, +4), second edge (0, +8h)   the view's +y side
     right  first edge (-8, +4), second edge (0, +8h)   the view's +x side
   The turn says which compass side each looks at (rows run north to south, columns west to east):
     turn 0: left S, right E · 1: left E, right N · 2: left N, right W · 3: left W, right S.

   THE LIGHT (pencil numbers, refined at the first render a person sees):
     sun     (east, north, up) = (cos alt sin az, cos alt cos az, sin alt); az clockwise from north
     direct  max(0, face . sun), zero when the sun is at or below the horizon
     sky     650 per mille at alt >= 6 deg, 300 at alt <= -12 deg, straight between
     level   sky + (1000 - sky) * direct
     warm    0 < alt < 15 deg: green x (1 - 0.07 w), blue x (1 - 0.18 w), w = (15 deg - alt) / 15 deg
     cool    alt < 0: red x (1 - 0.30 c), green x (1 - 0.15 c), c = min(1, -alt / 12 deg)
     channel floor(fill * level * gain / 10^6), never above its input
     emissive (v1.2, D8, optional) a face that makes its own light (a lit window, a lamp) keeps its fill: it is read and
             refused like any face, but the sun does not relight it

   USAGE
     node look-light.js light PICTURE.svg --turn K --sun ALT,AZ     the relit picture (centidegrees; exit 0, 2 refused)
     node look-light.js --selftest
   Library: light(picture, {turn, sun: [alt, az], normals?, emissive?}) -> {ok, svg} | {ok: false, reason}; facing(pts, turn); level(...)
   Browser: window.ForestGifts['look-light'].

   EDGE: look-light relights an iso-picture by the sun's position; it does NOT draw the lattice (iso-sink does), frame
   it (porch does), cast shadows, know the weather or the season beyond the sun's place, or name a colour.

   MIT License. No dependencies. No network, no clock, no randomness. */
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.2';
const EDGE = 'look-light relights an iso-picture by the sun\'s position; it does NOT draw the lattice (iso-sink does), '
  + 'frame it (porch does), cast shadows, know the weather or the season beyond the sun\'s place, or name a colour.';

// sin of whole degrees 0..90, x10000, rounded: a literal, so every engine reads the same integers
const SIN = [0, 175, 349, 523, 698, 872, 1045, 1219, 1392, 1564, 1736, 1908, 2079, 2250, 2419, 2588, 2756, 2924, 3090,
  3256, 3420, 3584, 3746, 3907, 4067, 4226, 4384, 4540, 4695, 4848, 5000, 5150, 5299, 5446, 5592, 5736, 5878, 6018, 6157,
  6293, 6428, 6561, 6691, 6820, 6947, 7071, 7193, 7314, 7431, 7547, 7660, 7771, 7880, 7986, 8090, 8192, 8290, 8387, 8480,
  8572, 8660, 8746, 8829, 8910, 8988, 9063, 9135, 9205, 9272, 9336, 9397, 9455, 9511, 9563, 9613, 9659, 9703, 9744, 9781,
  9816, 9848, 9877, 9903, 9925, 9945, 9962, 9976, 9986, 9994, 9998, 10000];

// the pencil numbers (LL4)
const SKY_DAY = 650, SKY_NIGHT = 300, DAY_ALT = 600, NIGHT_ALT = -1200, WARM_ALT = 1500;
const WARM_G = 70, WARM_B = 180, COOL_R = 300, COOL_G = 150;

function no(reason) { return { ok: false, reason }; }
const isInt = (v) => Number.isSafeInteger(v);
const fdiv = (a, b) => Math.floor(a / b);   // a, b safe integers, b > 0: exact here (|a| < 2^53)

// sin(cd) x10000 for an angle in integer centidegrees, interpolated between whole degrees
function sinC(cd) {
  let a = ((cd % 36000) + 36000) % 36000, sign = 1;
  if (a >= 18000) { a -= 18000; sign = -1; }
  if (a > 9000) a = 18000 - a;
  const d = fdiv(a, 100), f = a - d * 100;
  const v = d >= 90 ? SIN[90] : SIN[d] + fdiv((SIN[d + 1] - SIN[d]) * f, 100);
  return sign < 0 && v !== 0 ? -v : v;   // never -0
}
const cosC = (cd) => sinC(cd + 9000);

// a caller's normal (v1.1, D7): whole numbers (east, north, up) scaled so a unit normal is 10,000 long; its squared
// length must lie within 9,990^2 .. 10,010^2 (a normal rounded to whole numbers is within 2 of 10,000)
const NORMAL_UNIT = 10000, NORMAL_SQ = [9990 * 9990, 10010 * 10010];
function normalOk(v) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every((x) => isInt(x) && Math.abs(x) <= NORMAL_UNIT)) return false;
  const sq = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  return sq >= NORMAL_SQ[0] && sq <= NORMAL_SQ[1];
}
// the compass side a left or right face looks at, by turn; normals as (east, north, up)
const SIDES = { S: [0, -1, 0], E: [1, 0, 0], N: [0, 1, 0], W: [-1, 0, 0], up: [0, 0, 1] };
const BY_TURN = [{ left: 'S', right: 'E' }, { left: 'E', right: 'N' }, { left: 'N', right: 'W' }, { left: 'W', right: 'S' }];

// facing(pts, turn) -> 'up' | 'N' | 'E' | 'S' | 'W' | null: the face's world facing from its own shape (LL2)
function facing(pts, turn) {
  if (!Array.isArray(pts) || pts.length !== 4 || !isInt(turn) || turn < 0 || turn > 3) return null;
  const d01 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]], d12 = [pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]];
  const d23 = [pts[3][0] - pts[2][0], pts[3][1] - pts[2][1]];
  // three edges decide a quadrilateral: the fourth closes it (the four always sum to zero), so it is not checked
  if (d01[0] === 8 && d01[1] === 4 && d12[0] === -8 && d12[1] === 4 && d23[0] === -8 && d23[1] === -4) return 'up';
  const down = d12[0] === 0 && d12[1] > 0 && d12[1] % 8 === 0 && d23[0] === -d01[0] && d23[1] === -d01[1];
  if (down && d01[0] === 8 && d01[1] === 4) return BY_TURN[turn].left;
  if (down && d01[0] === -8 && d01[1] === 4) return BY_TURN[turn].right;
  return null;
}

// level(side, alt, az) -> [r, g, b] gains per million (level x tint), for a face facing `side` under the sun (LL4)
function level(side, alt, az) { return levelOf(SIDES[side], 1, alt, az); }
// levelOf(n, unit, alt, az): the same for a face whose normal is n, a whole-number (east, north, up) vector of length
// `unit` (1 for the compass sides, NORMAL_UNIT for a normal the caller gives, v1.1 D7): direct = floor(n . sun / unit)
function levelOf(n, unit, alt, az) {
  const ca = cosC(alt), sa = sinC(alt);                             // x10000
  const sun = [fdiv(ca * sinC(az), 10000), fdiv(ca * cosC(az), 10000), sa];   // x10000
  let direct = 0;
  if (alt > 0) { direct = fdiv(n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2], unit); if (direct < 0) direct = 0; }
  let sky;
  if (alt >= DAY_ALT) sky = SKY_DAY;
  else if (alt <= NIGHT_ALT) sky = SKY_NIGHT;
  else sky = SKY_NIGHT + fdiv((SKY_DAY - SKY_NIGHT) * (alt - NIGHT_ALT), DAY_ALT - NIGHT_ALT);
  const lv = sky * 10000 + (1000 - sky) * direct;                    // per mille x10000
  let gr = 1000, gg = 1000, gb = 1000;                              // per mille
  if (alt > 0 && alt < WARM_ALT) {
    const w = fdiv((WARM_ALT - alt) * 1000, WARM_ALT);
    gg = 1000 - fdiv(WARM_G * w, 1000); gb = 1000 - fdiv(WARM_B * w, 1000);
  } else if (alt < 0) {
    const c = alt <= NIGHT_ALT ? 1000 : fdiv(-alt * 1000, -NIGHT_ALT);
    gr = 1000 - fdiv(COOL_R * c, 1000); gg = 1000 - fdiv(COOL_G * c, 1000);
  }
  return [gr, gg, gb].map((g) => fdiv(lv * g, 10000));              // per million
}

/* >>> gift-block iso-picture · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* iso-picture: the grammar of iso-sink's picture, read strictly (lifted from plat-camera's readSvg, S01.1135, owed
   plat-camera-adopts-iso-picture). A picture is one header line with a whole-number viewBox whose width and height
   equal the header's own, then <g data-cell="r,c"> groups holding <polygon points="x,y ..." fill="#rrggbb"/> lines,
   each point a whole number or one with a hundredth at most and no zero on its end (27 Dec 2026: what lies on a slope
   meets its neighbour between two whole ones), then </svg> and one newline. Nothing else is a picture: no text, image, script, link,
   sound, animation or foreign object can be carried by one, so a frame that reads here carries no prompt, badge,
   counter, modal or sound cue. ipRead(text) -> {vx, vy, vw, vh, polys: [{pts, rgb}], body: [lines after the header]}
   or null; ipHead(vx, vy, vw, vh) -> the one header line for that viewBox. Every identifier is prefixed (IP_, ip).
   Tenants: porch (the first), plat-camera (S01.1135, its own reader stamped back). */
const IP_HEAD = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="(-?\d+) (-?\d+) (\d+) (\d+)" width="(\d+)" height="(\d+)" shape-rendering="crispEdges">$/;
const IP_POLY = /^<polygon points="([^"]+)" fill="#([0-9a-f]{6})"\/>$/;
const IP_POINT = /^-?\d+(?:\.\d?[1-9])?$/;
const IP_GROUP = /^<g data-cell="\d+,\d+">$/;
function ipRead(text) {
  if (typeof text !== 'string' || !text.endsWith('</svg>\n')) return null;
  const lines = text.slice(0, -1).split('\n');
  const h = IP_HEAD.exec(lines[0]);
  if (!h || lines[lines.length - 1] !== '</svg>') return null;
  const [vx, vy, vw, vh, w, ht] = h.slice(1).map(Number);
  if (![vx, vy, vw, vh, w, ht].every(Number.isSafeInteger)) return null;   // a rounded header would shift the picture
  if (vw !== w || vh !== ht || vw < 1 || vh < 1) return null;
  const polys = [];
  let open = false;
  for (const line of lines.slice(1, -1)) {
    if (IP_GROUP.test(line)) { if (open) return null; open = true; continue; }
    if (line === '</g>') { if (!open) return null; open = false; continue; }
    const m = IP_POLY.exec(line);
    if (!m || !open) return null;
    const pts = m[1].split(' ').map((p) => p.split(','));
    if (pts.length < 3 || pts.some((p) => p.length !== 2 || !p.every((x) => IP_POINT.test(x)))) return null;
    const P = pts.map((p) => [Number(p[0]), Number(p[1])]);
    if (P.some((p) => !p.every((v) => Number.isSafeInteger(Number.isInteger(v) ? v : Math.round(v * 100))))) return null;
    polys.push({ pts: P, rgb: [0, 2, 4].map((i) => parseInt(m[2].slice(i, i + 2), 16)) });
  }
  if (open) return null;
  return { vx, vy, vw, vh, polys, body: lines.slice(1) };
}
function ipHead(vx, vy, vw, vh) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}" shape-rendering="crispEdges">`;
}
/* <<< gift-block iso-picture <<< */

// light(picture, {turn, sun, normals}) -> {ok, svg} | {ok: false, reason}: the picture read by the house's iso-picture
// block, each polygon's fill relit by its face's facing, every other byte kept. `normals` (v1.1, D7, optional): one entry
// per polygon in order, null (the face is told by its shape, as in v1) or the face's own normal (NORMAL_UNIT long), so a
// picture with sloped faces (a draped lot, a pitched roof) is lit by each face's tilt. `emissive` (v1.2, D8, optional):
// one boolean per polygon in order; a true face makes its own light (a lit window), so it is read and refused like any
// face but keeps the fill it was given; without it the answer is v1.1's byte for byte
function light(picture, opts) {
  opts = opts || {};
  const turn = opts.turn === undefined ? 0 : opts.turn, sun = opts.sun;
  if (!isInt(turn) || turn < 0 || turn > 3) return no('turn-not-0-to-3');
  if (!Array.isArray(sun) || sun.length !== 2 || !isInt(sun[0]) || !isInt(sun[1]) || sun[0] < -9000 || sun[0] > 9000 ||
      sun[1] < 0 || sun[1] >= 36000) return no('sun-not-sun-table');
  const pic = ipRead(picture);
  if (pic === null) return no('picture-not-iso');
  const normals = opts.normals === undefined ? null : opts.normals;
  if (normals !== null && !Array.isArray(normals)) return no('normals-not-list');
  if (normals !== null && normals.length !== pic.polys.length) return no('normals-count');
  if (normals !== null) for (let i = 0; i < normals.length; i++) if (normals[i] !== null && !normalOk(normals[i])) return Object.assign(no('normal-bad'), { at: i });
  const emissive = opts.emissive === undefined ? null : opts.emissive;
  if (emissive !== null && !Array.isArray(emissive)) return no('emissive-not-list');
  if (emissive !== null && emissive.length !== pic.polys.length) return no('emissive-count');
  if (emissive !== null) for (let i = 0; i < emissive.length; i++) if (emissive[i] !== true && emissive[i] !== false) return Object.assign(no('emissive-bad'), { at: i });
  const head = picture.slice(0, picture.indexOf('\n'));
  const gains = {}, out = [head];
  let k = 0;
  for (const line of pic.body) {
    if (!line.startsWith('<polygon ')) { out.push(line); continue; }
    const nv = normals === null ? null : normals[k];
    const glow = emissive !== null && emissive[k];
    const p = pic.polys[k++];
    let g;
    if (nv !== null) {                                // a given normal: the face's own tilt, whatever its outline
      const key = nv.join(',');
      g = gains[key] || (gains[key] = levelOf(nv, NORMAL_UNIT, sun[0], sun[1]));
    } else {
      const side = facing(p.pts, turn);
      if (side === null) return no('face-not-iso');
      g = gains[side] || (gains[side] = level(side, sun[0], sun[1]));
    }
    if (glow) { out.push(line); continue; }              // D8: a face that makes its own light keeps its fill
    // a gain never passes 10^6 (sky + its share of direct is at most 1000 per mille, every tint at most 1000), so no
    // channel passes its input and none passes 255
    const hex = p.rgb.map((v, i) => fdiv(v * g[i], 1000000).toString(16).padStart(2, '0')).join('');
    out.push(line.replace(/fill="#[0-9a-f]{6}"\/>$/, 'fill="#' + hex + '"/>'));
  }
  return { ok: true, svg: out.join('\n') + '\n' };
}

function selftest(log) {
  log = log || ((s) => console.log(s));
  const pic = (fill, pts) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges">\n'
    + '<g data-cell="0,0">\n<polygon points="' + pts + '" fill="#' + fill + '"/>\n</g>\n</svg>\n';
  const TOP = '0,0 8,4 0,8 -8,4', LEFT = '-8,4 0,8 0,16 -8,12', RIGHT = '8,4 0,8 0,16 8,12';
  const fill = (r) => (r.ok ? /fill="#([0-9a-f]{6})"/.exec(r.svg)[1] : r.reason);
  const cases = [
    ['a top under a high noon sun keeps nearly all its colour', fill(light(pic('c8c8c8', TOP), { sun: [9000, 18000] })), 'c8c8c8'],
    ['a top at midnight is dark and blue', fill(light(pic('c8c8c8', TOP), { sun: [-3000, 0] })), '2a333c'],
    ['turn 0: a left face looks south, lit by a southern sun', facing([[-8, 4], [0, 8], [0, 16], [-8, 12]], 0), 'S'],
    ['turn 1: a right face looks north', facing([[8, 4], [0, 8], [0, 16], [8, 12]], 1), 'N'],
    ['a face turned from the sun gets sky light only', fill(light(pic('c8c8c8', RIGHT), { sun: [4500, 27000] })), '828282'],
    ['a picture with a script in it is refused', light('<svg><script/></svg>\n', { sun: [0, 0] }).reason, 'picture-not-iso'],
    ['v1.1: a top given its upward normal lights as a top', fill(light(pic('c8c8c8', TOP), { sun: [9000, 18000], normals: [[0, 0, 10000]] })), 'c8c8c8'],
    ['v1.2: an emissive face keeps its fill at midnight', fill(light(pic('e8c060', LEFT), { sun: [-3000, 0], emissive: [true] })), 'e8c060'],
  ];
  let bad = 0;
  for (const [name, got, want] of cases) { const ok = got === want; if (!ok) bad++; log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' — got ' + got)); }
  log('look-light selftest: ' + (cases.length - bad) + '/' + cases.length);
  return bad ? 1 : 0;
}

function main(argv) {
  if (argv[0] === '--selftest') return selftest();
  const i = argv.indexOf('--turn'), j = argv.indexOf('--sun'), q = argv.indexOf('--normals'), m = argv.indexOf('--emissive');
  if (argv[0] !== 'light' || argv.length !== 6 + (q < 0 ? 0 : 2) + (m < 0 ? 0 : 2) || i < 0 || j < 0) {
    const asked = argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h'); (asked ? process.stdout : process.stderr).write('usage: node look-light.js light PICTURE.svg --turn K --sun ALT,AZ [--normals NORMALS.json] [--emissive EMISSIVE.json] · --selftest\n'); return asked ? 0 : 2;
  }
  let normals, emissive;
  if (q >= 0) {
    try { normals = JSON.parse(require('fs').readFileSync(argv[q + 1], 'utf8')); } catch (e) { process.stderr.write('look-light: normals: ' + e.message + '\n'); return 2; }
  }
  if (m >= 0) {
    try { emissive = JSON.parse(require('fs').readFileSync(argv[m + 1], 'utf8')); } catch (e) { process.stderr.write('look-light: emissive: ' + e.message + '\n'); return 2; }
  }
  let text;
  try { text = require('fs').readFileSync(argv[1], 'utf8'); } catch (e) { process.stderr.write('look-light: ' + e.message + '\n'); return 2; }
  const sun = argv[j + 1].split(',').map(Number), turn = Number(argv[i + 1]);
  const o = { turn, sun };
  if (normals !== undefined) o.normals = normals;
  if (emissive !== undefined) o.emissive = emissive;
  const r = light(text, o);
  if (!r.ok) { process.stderr.write('look-light: ' + r.reason + '\n'); return 2; }
  process.stdout.write(r.svg);
  return 0;
}

const api = { VERSION, EDGE, SIN, NORMAL_UNIT, light, facing, level, levelOf, sinC, cosC };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['look-light'] = api; }
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) process.exitCode = main(process.argv.slice(2));
})();
