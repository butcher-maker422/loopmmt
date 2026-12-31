#!/usr/bin/env node
/* seed-terrain.js — a dependency-free gift that draws a lot's ground heights
   from an integer seed, as a window on one shared, unbounded terrain field.

   WHY THIS EXISTS. Two games on one shelf were about to grow two terrain
   generators: one draws whole worlds (DIKW), one draws house lots (the Plat).
   Two generators drift, and a lot cut from a world would stop matching the
   world it was cut from. This gift is the ONE field, written so that the
   height of a cell is a function of that cell alone. A lot is a window on
   the field: two lots that share cells share those heights exactly, so
   neighbouring lots share a watershed by construction, not by stitching.

   THE FIELD (the shared terrain family's reference construction, adopted
   cell for cell from the reference generator a world-building game uses):
     * macro: three layers of integer bilinear value noise on fixed periods
       (16, 8, 4 Small cells, times k = max(1, floor(region / 8))) with
       amplitudes 512, 256, 128, summed, on the Small grid;
     * detail: one refinement per size step (small 0, medium 1, large 2,
       huge 3). Each parent cell splits into a 2 x 2 block whose offsets sum
       to zero, so the block's mean is the parent EXACTLY (a Haar detail);
       the first step's amplitude is 64 and each step halves it;
     * the sea: `sea` notches of 64 units subtracted everywhere (-2..6).
   Every random number is blake2b (4-byte digest) over the Python repr of an
   integer tuple, read big-endian, so this gift and the Python reference
   compute the same bits on any engine. height(x, y) at step s is
       macro(x >> s, y >> s) + sum over steps of the offset of the cell's
       ancestor at that step,
   with floor division and arithmetic shifts, negatives included.

   ZOOM. A lot is usually far smaller than one cell of a world map, and the
   per-cell detail read one block per cell is static, not land (a lone bump
   or pit at every step boundary). With `zoom` m, block (x, y) lies inside
   field cell (floor(x / m), floor(y / m)) and takes the bilinear blend of
   that cell's four corners, floored: a smooth surface whose contours are
   terraces, passing EXACTLY through the field's height at every block whose
   coordinates are both multiples of m. zoom 1 is the field itself.

   SHAPE. Rows are y and columns are x: grid[r][c] is the height at
   (x0 + c, y0 + r), the shape the lattice's ground and a terrain record's
   heights grid already have. ground() quantizes on an absolute datum:
   floor(height / units), the sea at 0, so two lots' grounds agree where
   their windows overlap. genesis() wraps a ground grid as the lattice gift's
   create spec {side, zMin, zMax, ground}: zMin = min - below, zMax = max +
   above.

   EDGE: seed-terrain draws a lot's ground heights from a seed on the shared
   terrain field; it does NOT route water, draw lakes, bedrock, cliffs or
   erratics, choose a scale, or turn a seed word into a seed.

   Zero dependencies. MIT. Node or browser. The CLI's --hash uses node's own
   crypto; the module functions never hash with it, read a clock, or touch a
   file.
*/
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 1;
const SIZES = { small: 0, medium: 1, large: 2, huge: 3 };
const MACRO_PERIODS = [16, 8, 4];
const MACRO_AMPS = [512, 256, 128];
const DETAIL_AMP0 = 64;
const SEA_NOTCH = 64;
const SEA_RANGE = [-2, 6];
const COORD_LIMIT = 1 << 30;          // |x|, |y| stay inside 32-bit shifts
const REGION_MAX = 1 << 16;           // keeps every bilinear sum exact in a double
const SIDE_MAX = 4096;                // resource bound on a window's side
const ZOOM_MAX = 256;                 // blocks per field cell, at most
const Z_LIMIT = 1 << 20;              // the lattice gift's bound on |z|

function no(reason, extra) { return Object.assign({ ok: false, reason }, extra || {}); }
function isInt(n) { return typeof n === 'number' && Number.isInteger(n); }

/* ---- blake2b, 4-byte digest, 64-bit words held as (lo, hi) 32-bit pairs ---- */
const IV = new Uint32Array([
  0xf3bcc908, 0x6a09e667, 0x84caa73b, 0xbb67ae85, 0xfe94f82b, 0x3c6ef372, 0x5f1d36f1, 0xa54ff53a,
  0xade682d1, 0x510e527f, 0x2b3e6c1f, 0x9b05688c, 0xfb41bd6b, 0x1f83d9ab, 0x137e2179, 0x5be0cd19]);
const SIGMA = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
  [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4], [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
  [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13], [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
  [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11], [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
  [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5], [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0]];
const V = new Uint32Array(32), M = new Uint32Array(32), H = new Uint32Array(16);

function add64(a, b) {                 // V[a] += V[b]
  const lo = V[a] + V[b];
  V[a + 1] = V[a + 1] + V[b + 1] + (lo > 0xffffffff ? 1 : 0);
  V[a] = lo;
}
function add64m(a, i) {                // V[a] += M[i]
  const lo = V[a] + M[i];
  V[a + 1] = V[a + 1] + M[i + 1] + (lo > 0xffffffff ? 1 : 0);
  V[a] = lo;
}
function xorRotr(d, a, n) {            // V[d] = rotr64(V[d] ^ V[a], n)
  const lo = V[d] ^ V[a], hi = V[d + 1] ^ V[a + 1];
  if (n === 32) { V[d] = hi; V[d + 1] = lo; return; }
  if (n < 32) {
    V[d] = (lo >>> n) | (hi << (32 - n)); V[d + 1] = (hi >>> n) | (lo << (32 - n)); return;
  }
  const m = n - 32;                    // 63: rotate right 63 = left 1
  V[d] = (hi >>> m) | (lo << (32 - m)); V[d + 1] = (lo >>> m) | (hi << (32 - m));
}
function G(a, b, c, d, x, y) {
  add64(a, b); add64m(a, x); xorRotr(d, a, 32);
  add64(c, d); xorRotr(b, c, 24);
  add64(a, b); add64m(a, y); xorRotr(d, a, 16);
  add64(c, d); xorRotr(b, c, 63);
}
function compress(block, off, count, last) {
  for (let i = 0; i < 16; i++) { V[i] = H[i]; V[i + 16] = IV[i]; }
  V[24] ^= count; V[25] ^= Math.floor(count / 0x100000000);
  if (last) { V[28] = ~V[28]; V[29] = ~V[29]; }
  for (let i = 0; i < 32; i++) {
    const p = off + i * 4;
    M[i] = (block[p] | (block[p + 1] << 8) | (block[p + 2] << 16) | (block[p + 3] << 24)) >>> 0;
  }
  for (let r = 0; r < 12; r++) {
    const s = SIGMA[r % 10];
    G(0, 8, 16, 24, s[0] * 2, s[1] * 2); G(2, 10, 18, 26, s[2] * 2, s[3] * 2);
    G(4, 12, 20, 28, s[4] * 2, s[5] * 2); G(6, 14, 22, 30, s[6] * 2, s[7] * 2);
    G(0, 10, 20, 30, s[8] * 2, s[9] * 2); G(2, 12, 22, 24, s[10] * 2, s[11] * 2);
    G(4, 14, 16, 26, s[12] * 2, s[13] * 2); G(6, 8, 18, 28, s[14] * 2, s[15] * 2);
  }
  for (let i = 0; i < 16; i++) H[i] ^= V[i] ^ V[i + 16];
}
/* blake2b32(ascii) -> the 4-byte digest read big-endian, as hashlib.blake2b(s, digest_size=4) */
function blake2b32(text) {
  H.set(IV);
  H[0] ^= 0x01010004;                  // param block: digest length 4, no key, fanout 1, depth 1
  const n = text.length, blocks = Math.max(1, Math.ceil(n / 128));
  const buf = new Uint8Array(blocks * 128);
  for (let i = 0; i < n; i++) buf[i] = text.charCodeAt(i);
  for (let b = 0; b < blocks; b++) {
    const last = b === blocks - 1;
    compress(buf, b * 128, last ? n : (b + 1) * 128, last);
  }
  const w = H[0];                      // the first four output bytes are H[0]'s low word, little-endian
  return (((w & 0xff) << 24) | (((w >>> 8) & 0xff) << 16) | (((w >>> 16) & 0xff) << 8) | (w >>> 24)) >>> 0;
}

/* pyRepr(tuple) — Python's repr of a tuple, on the hash key's domain only: safe integers and identifier strings
   ([A-Za-z0-9_], which Python quotes plainly). A one-item tuple keeps its comma. Anything else throws: this is the
   key writer, not a general repr (Outside Read the-plat-seed-terrain/1, finding 3). */
function pyRepr(items) {
  const parts = items.map((v) => {
    if (typeof v === 'string' && /^[A-Za-z0-9_]*$/.test(v)) return "'" + v + "'";
    if (Number.isSafeInteger(v)) return String(v);
    throw new TypeError('pyRepr: outside the hash key domain (safe integers, identifier strings)');
  });
  return '(' + parts.join(', ') + (parts.length === 1 ? ',)' : ')');
}
function sym(seed, amp, items) {
  return blake2b32(pyRepr([seed].concat(items))) % (2 * amp + 1) - amp;
}

/* field({seed, size, region = 8, sea = 0, zoom = 1}) -> {ok, field} */
function field(spec) {
  if (!spec || typeof spec !== 'object') return no('spec-not-object');
  const { seed, size } = spec;
  const region = spec.region === undefined ? 8 : spec.region;
  const sea = spec.sea === undefined ? 0 : spec.sea;
  const zoom = spec.zoom === undefined ? 1 : spec.zoom;
  if (!Number.isSafeInteger(seed)) return no('seed-not-int');
  if (!Object.prototype.hasOwnProperty.call(SIZES, size)) return no('size-unknown', { sizes: Object.keys(SIZES) });
  if (!isInt(region) || region < 1 || region > REGION_MAX) return no('region-out-of-range');
  if (!isInt(sea) || sea < SEA_RANGE[0] || sea > SEA_RANGE[1]) return no('sea-out-of-range', { range: SEA_RANGE });
  if (!isInt(zoom) || zoom < 1 || zoom > ZOOM_MAX) return no('zoom-out-of-range', { max: ZOOM_MAX });
  const k = Math.max(1, Math.floor(region / 8));
  const layers = MACRO_PERIODS.map((q, i) => [Math.max(1, q * k), MACRO_AMPS[i]]);
  return { ok: true, field: { v: VERSION, seed, size, step: SIZES[size], k, sea, zoom, layers,
    corner: new Map(), offsets: new Map(), cells: new Map() } };
}

function cornerValue(F, layer, amp, gx, gy) {
  const key = layer + ',' + gx + ',' + gy;
  let v = F.corner.get(key);
  if (v === undefined) { v = sym(F.seed, amp, [layer, gx, gy]); F.corner.set(key, v); }
  return v;
}
function macro(F, x, y) {
  let total = 0;
  for (let layer = 0; layer < F.layers.length; layer++) {
    const [p, amp] = F.layers[layer];
    const gy = Math.floor(y / p), fy = y - gy * p, gx = Math.floor(x / p), fx = x - gx * p;
    const v00 = cornerValue(F, layer, amp, gx, gy), v10 = cornerValue(F, layer, amp, gx + 1, gy);
    const v01 = cornerValue(F, layer, amp, gx, gy + 1), v11 = cornerValue(F, layer, amp, gx + 1, gy + 1);
    const top = v00 * (p - fx) + v10 * fx, bot = v01 * (p - fx) + v11 * fx;
    total += Math.floor((top * (p - fy) + bot * fy) / (p * p));
  }
  return total;
}
function offset(F, step, px, py, child) {
  const key = step + ',' + px + ',' + py;
  let abc = F.offsets.get(key);
  if (abc === undefined) {
    const amp = Math.max(1, DETAIL_AMP0 >> (step - 1));
    const a = sym(F.seed, amp, ['d', step, px, py, 0]), b = sym(F.seed, amp, ['d', step, px, py, 1]);
    const c = sym(F.seed, amp, ['d', step, px, py, 2]);
    abc = [a, b, c, -(a + b + c)];
    F.offsets.set(key, abc);
  }
  return abc[child];
}

/* heightAt(field, x, y) -> the field's integer height at one cell (no range check: use window for that) */
function heightAt(F, x, y) {
  const s = F.step;
  let v = macro(F, x >> s, y >> s);
  for (let step = 1; step <= s; step++) {
    const shift = s - step, cx = x >> shift, cy = y >> shift;
    v += offset(F, step, cx >> 1, cy >> 1, ((cy & 1) << 1) | (cx & 1));
  }
  return v - F.sea * SEA_NOTCH;
}

/* sampleAt(field, x, y) -> the height at block (x, y) with `zoom` blocks per field cell: bilinear between the four
   cell corners around it, floored, so a block on a corner (x, y both multiples of zoom) is that cell's height exactly */
function cellAt(F, cx, cy) {
  const key = cx + ',' + cy;
  let v = F.cells.get(key);
  if (v === undefined) { v = heightAt(F, cx, cy); F.cells.set(key, v); }
  return v;
}
function sampleAt(F, x, y) {
  const m = F.zoom;
  if (m === 1) return heightAt(F, x, y);
  const cy = Math.floor(y / m), fy = y - cy * m, cx = Math.floor(x / m), fx = x - cx * m;
  const s = cellAt(F, cx, cy) * (m - fx) * (m - fy) + cellAt(F, cx + 1, cy) * fx * (m - fy) +
    cellAt(F, cx, cy + 1) * (m - fx) * fy + cellAt(F, cx + 1, cy + 1) * fx * fy;
  return Math.floor(s / (m * m));
}

function checkWindow(w) {
  if (!w || typeof w !== 'object') return no('window-not-object');
  const { x0, y0, side } = w;
  if (!isInt(side) || side < 1 || side > SIDE_MAX) return no('side-out-of-range', { max: SIDE_MAX });
  if (!isInt(x0) || !isInt(y0)) return no('origin-not-int');
  if (x0 < -COORD_LIMIT || y0 < -COORD_LIMIT || x0 + side > COORD_LIMIT || y0 + side > COORD_LIMIT) {
    return no('origin-out-of-range', { limit: COORD_LIMIT });
  }
  return { ok: true };
}

/* heights(spec, {x0, y0, side}) -> {ok, heights}: heights[r][c] = height at (x0 + c, y0 + r) */
function heights(spec, w) {
  const f = field(spec); if (!f.ok) return f;
  const okw = checkWindow(w); if (!okw.ok) return okw;
  const F = f.field, grid = [];
  for (let r = 0; r < w.side; r++) {
    const row = new Array(w.side);
    for (let c = 0; c < w.side; c++) row[c] = sampleAt(F, w.x0 + c, w.y0 + r);
    grid.push(row);
  }
  return { ok: true, heights: grid };
}

/* quantize(heights, units) -> floor(h / units) on the absolute datum */
function quantize(heights, units) {
  return heights.map((row) => row.map((v) => Math.floor(v / units)));
}

/* ground(spec, {x0, y0, side, units}) -> {ok, ground} in whole vertical steps */
function ground(spec, w) {
  if (!w || !isInt(w.units) || w.units < 1) return no('units-not-positive-int');
  const got = heights(spec, w); if (!got.ok) return got;
  return { ok: true, ground: quantize(got.heights, w.units) };
}

/* genesis(spec, {x0, y0, side, units, below = 4, above = 16}) -> {ok, genesis}: the lattice gift's create spec */
function genesis(spec, w) {
  const below = w && w.below !== undefined ? w.below : 4;
  const above = w && w.above !== undefined ? w.above : 16;
  if (!isInt(below) || below < 0 || !isInt(above) || above < 0) return no('band-margin-not-natural');
  const got = ground(spec, w); if (!got.ok) return got;
  let lo = Infinity, hi = -Infinity;
  for (const row of got.ground) for (const v of row) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const zMin = lo - below, zMax = hi + above;
  if (zMin < -Z_LIMIT || zMax > Z_LIMIT) return no('z-beyond-limit');
  if (!(zMin < zMax)) return no('z-band-empty');
  return { ok: true, genesis: { side: w.side, zMin, zMax, ground: got.ground } };
}

const api = { VERSION, SIZES, SEA_RANGE, SIDE_MAX, COORD_LIMIT, ZOOM_MAX, blake2b32, pyRepr, field, heightAt, sampleAt, heights,
  quantize, ground, genesis };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['seed-terrain'] = api; }

const HELP = `seed-terrain — a lot's ground heights from an integer seed, as a window on one shared terrain field

  node seed-terrain.js heights --seed S --size SIZE --x0 X --y0 Y --side N [--zoom M] [--region R] [--sea K] [--hash]
  node seed-terrain.js ground  --seed S --size SIZE --x0 X --y0 Y --side N --units U [...] [--hash]
  node seed-terrain.js genesis --seed S --size SIZE --x0 X --y0 Y --side N --units U [--below B] [--above A] [--hash]
  node seed-terrain.js at      --seed S --size SIZE --x X --y Y [--region R] [--sea K]

  SIZE is small, medium, large or huge (the refinement step one cell is); --zoom M reads M blocks per cell,
  bilinear between cell corners (default 1: a block is a cell). heights and ground print one JSON
  grid, rows y, columns x; genesis prints the lattice gift's create spec {side, zMin, zMax, ground}, which
  'node lattice.js fold' takes as its first line. --hash prints the sha256 of that text instead.

  Edge: draws ground heights only; no water, lakes, bedrock, cliffs or erratics; no scale; no seed words.
  Exit 0 ok · 3 refused (the reason on stderr as JSON) · 2 usage.`;

function main(argv) {
  const say = (s) => process.stdout.write(s + '\n');
  const refuse = (res) => { process.stderr.write(JSON.stringify(res) + '\n'); return 3; };
  const cmd = argv[0];
  if (cmd === '--help' || cmd === '-h') { say(HELP); return 0; }
  const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const num = (name) => {
    const t = flag(name);
    if (t === undefined) return undefined;
    return /^-?[0-9]{1,16}$/.test(t) ? Number(t) : NaN;
  };
  const spec = { seed: num('--seed'), size: flag('--size') };
  if (flag('--region') !== undefined) spec.region = num('--region');
  if (flag('--sea') !== undefined) spec.sea = num('--sea');
  if (flag('--zoom') !== undefined) spec.zoom = num('--zoom');
  const emit = (text) => {
    if (argv.includes('--hash')) say(require('crypto').createHash('sha256').update(text).digest('hex'));
    else say(text);
    return 0;
  };
  if (cmd === 'at') {
    const f = field(spec); if (!f.ok) return refuse(f);
    const x = num('--x'), y = num('--y');
    if (!isInt(x) || !isInt(y) || Math.abs(x) > COORD_LIMIT || Math.abs(y) > COORD_LIMIT) {
      return refuse(no('origin-out-of-range', { limit: COORD_LIMIT }));
    }
    say(String(heightAt(f.field, x, y))); return 0;
  }
  const w = { x0: num('--x0'), y0: num('--y0'), side: num('--side') };
  if (flag('--units') !== undefined) w.units = num('--units');
  if (flag('--below') !== undefined) w.below = num('--below');
  if (flag('--above') !== undefined) w.above = num('--above');
  if (cmd === 'heights') { const r = heights(spec, w); return r.ok ? emit(JSON.stringify(r.heights)) : refuse(r); }
  if (cmd === 'ground') { const r = ground(spec, w); return r.ok ? emit(JSON.stringify(r.ground)) : refuse(r); }
  if (cmd === 'genesis') {
    const r = genesis(spec, w); if (!r.ok) return refuse(r);
    const g = r.genesis;
    return emit('{"side":' + g.side + ',"zMin":' + g.zMin + ',"zMax":' + g.zMax + ',"ground":' +
      JSON.stringify(g.ground) + '}');
  }
  process.stderr.write(HELP + '\n'); return 2;
}

// exitCode, never process.exit(): exit() ends node before a piped stdout drains, cutting a large grid at 64 KiB
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}
})();
