#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// plat-camera — a stamped still of an isometric view: iso-sink's SVG in, a PNG out that says where it came from.
//
// Give it the picture iso-sink draws (its SVG, exactly as iso-sink writes it) and a stamp: the lot, the moment in the
// lot's log, the eye the picture was drawn from, and whose weather it is. It paints each polygon in order at a whole
// number of pixels per unit, each pixel coloured by the last polygon whose interior holds the pixel's centre, and writes
// a PNG that carries the stamp as text: one quiet "made in The Plat" line and the stamp itself. No stamp, no photo.
// The same picture and stamp give the same bytes.
//
//   node plat-camera.js shoot PHOTO.json [--out FILE] [--hash]   the PNG (to FILE, or stdout); --hash: its sha256
//   node plat-camera.js spans PHOTO.json                         the painted runs as ppm-raster's JSONL primitives
//   node plat-camera.js --help
//
// PHOTO.json is {"svg": "<iso-sink's SVG>", "stamp": {...}, "bg": "#rrggbb"?}.
//
// plat-camera turns iso-sink's picture into a stamped PNG and carries the stamp it is given; it does NOT draw the
// lattice, light or shade a scene, trace paths, place a camera in 3D, choose what is photographed, or record where on
// Earth a lot is.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written but --out.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'plat-camera turns iso-sink\'s picture into a stamped PNG and carries the stamp it is given; it does NOT '
  + 'draw the lattice, light or shade a scene, trace paths, place a camera in 3D, choose what is photographed, or '
  + 'record where on Earth a lot is.';
const MAX_SIDE = 4096;
const MAX_SCALE = 16;
const DEFAULT_BG = '#ffffff';
const SOFTWARE = 'The Plat (plat-camera ' + VERSION + ')';
const STAMP_KEYS = ['eye', 'log', 'lot', 'weather'];
const EYE_KEYS = ['cut', 'scale', 'turn', 'window'];
const WORD = /^[A-Za-z0-9 _.,'-]{1,80}$/;          // ASCII words: no place for a coordinate pair's degree marks

function no(reason) { return { ok: false, reason }; }
const isInt = (v) => typeof v === 'number' && Number.isSafeInteger(v);
const isNat = (v) => isInt(v) && v >= 0;
// compared key by key: a joined string lets one key holding a comma pass as two (support-check read 1 f2's class)
const sameKeys = (o, keys) => { if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
  const k = Object.keys(o).sort(); return k.length === keys.length && k.every((x, i) => x === keys[i]); };

// ---- the stamp: closed, every field checked; a photo of a made world never carries a place on Earth ----------------
function checkStamp(s) {
  if (s === undefined || s === null) return 'stamp-missing';
  if (!sameKeys(s, STAMP_KEYS)) return 'stamp-bad';
  if (typeof s.lot !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(s.lot)) return 'stamp-bad';
  if (!isNat(s.log)) return 'stamp-bad';
  if (typeof s.weather !== 'string' || !WORD.test(s.weather)) return 'stamp-bad';
  const e = s.eye;
  if (!sameKeys(e, EYE_KEYS)) return 'stamp-bad';
  if (!isInt(e.turn) || e.turn < 0 || e.turn > 3) return 'stamp-bad';
  if (!(e.cut === null || isInt(e.cut))) return 'stamp-bad';
  // each slot read by index: a sparse array's hole is a missing value, never skipped (Outside Read plat-camera/1 #4)
  const win = e.window;
  if (!(win === null || (Array.isArray(win) && win.length === 3 && [0, 1, 2].every((i) => i in win && isNat(win[i]))
    && win[2] > 0))) {
    return 'stamp-bad';
  }
  if (!isInt(e.scale) || e.scale < 1 || e.scale > MAX_SCALE) return 'stamp-bad';
  // content after shape (#5): no digit in the weather words, so no coordinate in any notation rides in the stamp (#2).
  // The words can still name a place; that guarantee belongs to the weather source's closed vocabulary, not here.
  if (/[0-9]/.test(s.weather)) return 'stamp-has-coordinates';
  return null;
}

function madeLine(s) {
  // the one quiet line (plan §3.9: honest, never a watermark); U+00B7 is Latin-1, so PNG text carries it as one byte
  return 'Made in The Plat · lot ' + s.lot + ' · moment ' + s.log + ' · ' + s.weather;
}

// ---- iso-sink's SVG, read in its own grammar and nothing looser -------------------------------------------------------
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
// readSvg(text) -> {vx, vy, vw, vh, polys} or null: the iso-picture block's reader, this gift's own grammar lifted into
// the block at S01.1135 for the porch's frame law and stamped back here (owed plat-camera-adopts-iso-picture; D12)
function readSvg(text) {
  const r = ipRead(text);
  return r === null ? null : { vx: r.vx, vy: r.vy, vw: r.vw, vh: r.vh, polys: r.polys };
}

// ---- coverage: a pixel takes the colour of the last polygon whose interior holds its centre ---------------------------
// Doubled integers keep it exact: the centre of pixel (i, j) is (2i+1, 2j+1); a polygon vertex (x, y) of the view is
// (2s(x - vx), 2s(y - vy)). A shape with a point between two whole ones is held in hundredths, and so is the row it's
// read on: k is how many to a doubled pixel, 1 or 100. An edge crosses the row's centre line when exactly one end is at or below it; the crossing's
// doubled x is a rational p/q. Even-odd: pixel i is inside when its centre lies in [x1, x2) or [x3, x4) ... of the
// sorted crossings, the half-open rule both readers share.
function rowSpans(poly2, cy, W, k100) {
  const xs = [];
  const n = poly2.length;
  for (let k = 0; k < n; k++) {
    const [x1, y1] = poly2[k], [x2, y2] = poly2[(k + 1) % n];
    if ((y1 <= cy) === (y2 <= cy)) continue;
    // x at cy: x1 + (cy - y1)(x2 - x1)/(y2 - y1) = p/q with q > 0
    let p = x1 * (y2 - y1) + (cy - y1) * (x2 - x1), q = y2 - y1;
    if (q < 0) { p = -p; q = -q; }
    xs.push([p, q * k100]);
  }
  xs.sort((a, b) => a[0] * b[1] - b[0] * a[1]);
  const spans = [];
  for (let k = 0; k + 1 < xs.length; k += 2) {
    // first i with 2i+1 >= pa/qa: i >= (pa - qa)/(2qa); last i with 2i+1 < pb/qb: i < (pb - qb)/(2qb)
    const [pa, qa] = xs[k], [pb, qb] = xs[k + 1];
    const lo = Math.max(0, ceilDiv(pa - qa, 2 * qa));
    const hi = Math.min(W - 1, ceilDiv(pb - qb, 2 * qb) - 1);
    if (hi >= lo) spans.push([lo, hi]);
  }
  return spans;
}
function ceilDiv(a, b) { return -Math.floor(-a / b); }   // b > 0; the Number path's operands stay inside 2^53

// The same rule in BigInt, for a polygon whose doubled coordinates pass FAST: exact for any accepted input (#1).
function rowSpansBig(poly2, cy, W, k100) {
  const xs = [];
  const n = poly2.length;
  for (let k = 0; k < n; k++) {
    const [x1, y1] = poly2[k], [x2, y2] = poly2[(k + 1) % n];
    if ((y1 <= cy) === (y2 <= cy)) continue;
    let p = x1 * (y2 - y1) + (cy - y1) * (x2 - x1), q = y2 - y1;
    if (q < 0n) { p = -p; q = -q; }
    xs.push([p, q * k100]);
  }
  xs.sort((a, b) => { const d = a[0] * b[1] - b[0] * a[1]; return d < 0n ? -1 : d > 0n ? 1 : 0; });
  const spans = [];
  const cdiv = (a, b) => { const q = a / b; return (a % b !== 0n && a > 0n) ? q + 1n : q; };   // ceil, b > 0
  const Wb = BigInt(W);
  for (let k = 0; k + 1 < xs.length; k += 2) {
    const [pa, qa] = xs[k], [pb, qb] = xs[k + 1];
    let lo = cdiv(pa - qa, 2n * qa), hi = cdiv(pb - qb, 2n * qb) - 1n;
    if (lo < 0n) lo = 0n;
    if (hi > Wb - 1n) hi = Wb - 1n;
    if (hi >= lo) spans.push([Number(lo), Number(hi)]);
  }
  return spans;
}
// |doubled coordinate| <= 2^16 keeps every product in rowSpans (at most 12 * 2^48) inside 2^53
const FAST = 65536;

function paint(svg, scale, bgRgb) {
  const W = svg.vw * scale, H = svg.vh * scale;
  const px = new Uint8Array(W * H * 3);
  for (let i = 0; i < px.length; i += 3) { px[i] = bgRgb[0]; px[i + 1] = bgRgb[1]; px[i + 2] = bgRgb[2]; }
  const runs = [];                                          // [y, x, len, rgb] in paint order: ppm-raster's hlines
  for (const poly of svg.polys) {
    const k = poly.pts.every((p) => p.every(Number.isInteger)) ? 1 : 100, K = BigInt(k), big1 = (v, from) => (k === 1 ? BigInt(v) : BigInt(Math.round(v * 100))) - K * BigInt(from);
    const s2 = 2n * BigInt(scale), [r, g, b] = poly.rgb;
    const big = poly.pts.map(([x, y]) => [s2 * big1(x, svg.vx), s2 * big1(y, svg.vy)]);
    const fast = k === 1 && big.every(([x, y]) => x <= BigInt(FAST) && x >= -BigInt(FAST) && y <= BigInt(FAST) && y >= -BigInt(FAST));
    let ymin = big[0][1], ymax = big[0][1];
    for (const [, y] of big) { if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
    // rows whose centre 2j+1 lies in [ymin, ymax], clamped to the picture (BigInt, then back to a small Number)
    const fl = (a) => (a >= 0n ? a / (2n * K) : -((-a + 2n * K - 1n) / (2n * K)));        // floor(a / 2k)
    const lo2 = -fl(-(ymin - K)), hi2 = fl(ymax - K);
    const j0 = lo2 < 0n ? 0 : lo2 > BigInt(H) ? H : Number(lo2), j1 = hi2 > BigInt(H - 1) ? H - 1 : hi2 < -1n ? -1 : Number(hi2);
    const p2 = fast ? big.map(([x, y]) => [Number(x), Number(y)]) : big;
    for (let j = j0; j <= j1; j++) {
      const row = fast ? rowSpans(p2, 2 * j + 1, W, 1) : rowSpansBig(p2, BigInt(2 * j + 1) * K, W, K);
      for (const [lo, hi] of row) {
        for (let o = (j * W + lo) * 3, e = (j * W + hi) * 3; o <= e; o += 3) { px[o] = r; px[o + 1] = g; px[o + 2] = b; }
        runs.push([j, lo, hi - lo + 1, poly.rgb]);
      }
    }
  }
  return { W, H, px, runs };
}

// ---- PNG: RGB, filter 0, stored deflate blocks (no compressor, so the bytes are fixed by the pixels alone) ----------
// eight tables of 256: CRC[k][n] is byte n followed by k zero bytes, so eight bytes are read at a turn (D13). The sum is the plain table's
const CRC = (() => { const t = Array.from({ length: 8 }, () => new Int32Array(256)); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[0][n] = c; } for (let k = 1; k < 8; k++) for (let n = 0; n < 256; n++) t[k][n] = t[0][t[k - 1][n] & 255] ^ (t[k - 1][n] >>> 8); return t; })();
function crc32(bytes) {
  const [t0, t1, t2, t3, t4, t5, t6, t7] = CRC, n = bytes.length, m = n - (n % 8); let c = -1, i = 0;
  for (; i < m; i += 8) { c ^= bytes[i] | bytes[i + 1] << 8 | bytes[i + 2] << 16 | bytes[i + 3] << 24; c = t7[c & 255] ^ t6[c >>> 8 & 255] ^ t5[c >>> 16 & 255] ^ t4[c >>> 24] ^ t3[bytes[i + 4]] ^ t2[bytes[i + 5]] ^ t1[bytes[i + 6]] ^ t0[bytes[i + 7]]; }
  for (; i < n; i++) c = t0[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0; }
function adler32(bytes) { let a = 1, b = 0; const n = bytes.length; for (let i = 0; i < n;) { const e = Math.min(n, i + 5552); for (; i < e; i++) { a += bytes[i]; b += a; } a %= 65521; b %= 65521; } return ((b << 16) | a) >>> 0; }
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
function latin1(s) { const out = []; for (const ch of s) { const c = ch.codePointAt(0); if (c > 255) throw new Error('not Latin-1'); out.push(c); } return Uint8Array.from(out); }
function cat(parts) {
  let n = 0; for (const p of parts) n += p.length;
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function chunk(type, data) {
  const body = cat([latin1(type), data]);
  return cat([Uint8Array.from(u32(data.length)), body, Uint8Array.from(u32(crc32(body)))]);
}
function zlibStored(raw) {
  const nblocks = Math.max(1, Math.ceil(raw.length / 65535));
  const out = new Uint8Array(2 + raw.length + 5 * nblocks + 4);
  out[0] = 0x78; out[1] = 0x01;
  let o = 2;
  for (let b = 0; b < nblocks; b++) {
    const off = b * 65535, len = Math.min(65535, raw.length - off);
    out[o++] = b === nblocks - 1 ? 1 : 0;
    out[o++] = len & 255; out[o++] = len >>> 8; out[o++] = ~len & 255; out[o++] = (~len >>> 8) & 255;
    out.set(raw.subarray(off, off + len), o); o += len;
  }
  out.set(u32(adler32(raw)), o);
  return out;
}
function png(W, H, px, texts) {
  const raw = new Uint8Array(H * (W * 3 + 1));
  for (let j = 0; j < H; j++) raw.set(px.subarray(j * W * 3, (j + 1) * W * 3), j * (W * 3 + 1) + 1);   // filter 0
  const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', Uint8Array.from([].concat(u32(W), u32(H), [8, 2, 0, 0, 0])))];
  for (const [k, v] of texts) parts.push(chunk('tEXt', cat([latin1(k), Uint8Array.from([0]), latin1(v)])));
  parts.push(chunk('IDAT', zlibStored(raw)), chunk('IEND', new Uint8Array(0)));
  return cat(parts);
}

function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v);
}

function readBg(bg) {
  if (bg === undefined) bg = DEFAULT_BG;
  const m = typeof bg === 'string' && /^#([0-9a-f]{6})$/.exec(bg);
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
}

// develop(svgText, stamp, opts) -> {ok: true, W, H, px, runs, texts} or {ok: false, reason}: the photo before its bytes
function develop(svgText, stamp, opts) {
  const o = opts || {};
  const bad = checkStamp(stamp);
  if (bad) return no(bad);
  const bg = readBg(o.bg);
  if (!bg) return no('bg-bad');
  const svg = readSvg(svgText);
  if (!svg) return no('svg-not-iso-sink');
  const scale = stamp.eye.scale;
  if (svg.vw * scale > MAX_SIDE || svg.vh * scale > MAX_SIDE) return no('over-resolution');
  const { W, H, px, runs } = paint(svg, scale, bg);
  // the record carries the resolved sky beside the stamp: every input that changes a pixel is in the key (#3)
  const texts = [['Software', SOFTWARE], ['Description', madeLine(stamp)], ['plat-stamp', canonical(Object.assign({}, stamp, { sky: o.bg === undefined ? DEFAULT_BG : o.bg }))]];
  return { ok: true, W, H, px, runs, texts };
}

// shoot(svgText, stamp, opts) -> {ok: true, png: Uint8Array, width, height} or {ok: false, reason}
function shoot(svgText, stamp, opts) {
  const d = develop(svgText, stamp, opts);
  if (!d.ok) return d;
  return { ok: true, png: png(d.W, d.H, d.px, d.texts), width: d.W, height: d.H };
}

// spans(svgText, stamp, opts) -> ppm-raster's JSONL lines: the header, then one hline per painted run in paint order
function spans(svgText, stamp, opts) {
  const d = develop(svgText, stamp, opts);
  if (!d.ok) return d;
  const bg = readBg((opts || {}).bg);
  const lines = [JSON.stringify({ w: d.W, h: d.H, bg })];
  for (const [y, x, len, rgb] of d.runs) lines.push(JSON.stringify({ kind: 'hline', x, y, len, rgb }));
  return { ok: true, lines };
}

const api = { shoot, spans, develop, checkStamp, readSvg, madeLine, canonical, crc32, adler32, VERSION, EDGE, MAX_SIDE, MAX_SCALE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['plat-camera'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'plat-camera ' + VERSION,
    '  node plat-camera.js shoot PHOTO.json [--out FILE] [--hash]   the stamped PNG (stdout or FILE; --hash its sha256)',
    '  node plat-camera.js spans PHOTO.json                         the painted runs as ppm-raster JSONL',
    '  PHOTO.json: {"svg": "<iso-sink SVG>", "stamp": {"lot", "log", "eye": {"turn", "cut", "window", "scale"}, "weather"}, "bg"?}',
    '  exit 0 ok · 3 refused (one JSON line on stderr: {"ok": false, "reason": ...}) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (!cmd || cmd === '--help' || cmd === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = cmd ? 0 : 2; return; }
  if ((cmd !== 'shoot' && cmd !== 'spans') || !argv[1]) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const fs = require('fs');
  let photo, parsed = true;
  try { photo = JSON.parse(fs.readFileSync(argv[1], 'utf8')); } catch (e) { parsed = false; }
  const refuse = (r) => { process.stderr.write(JSON.stringify(no(r)) + '\n'); process.exitCode = 3; };
  if (!parsed) return refuse('photo-unreadable');
  if (!photo || typeof photo !== 'object' || Array.isArray(photo)) return refuse('photo-not-object');
  if (cmd === 'spans') {
    const r = spans(photo.svg, photo.stamp, { bg: photo.bg });
    if (!r.ok) return refuse(r.reason);
    process.stdout.write(r.lines.join('\n') + '\n');
    process.exitCode = 0;
    return;
  }
  const oi = argv.indexOf('--out');
  if (oi !== -1 && (!argv[oi + 1] || argv[oi + 1].startsWith('--'))) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const r = shoot(photo.svg, photo.stamp, { bg: photo.bg });
  if (!r.ok) return refuse(r.reason);
  const buf = Buffer.from(r.png);
  if (argv.includes('--hash')) process.stdout.write(require('crypto').createHash('sha256').update(buf).digest('hex') + '\n');
  else if (argv.includes('--out')) fs.writeFileSync(argv[argv.indexOf('--out') + 1], buf);
  else process.stdout.write(buf);
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
