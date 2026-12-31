#!/usr/bin/env node
/* porch.js — a dependency-free gift that frames the Plat's porch: the lot pulled back like a bonsai on its stand,
   facing the front the player set, in iso-sink's picture and nothing else.

   WHY THIS EXISTS. The porch is the Chill State: the tools fall away and the player looks at what they made while
   the world keeps running (the Plat's plan §3.9). Two things make it honest. Its eye must be the lot's, never the
   building's: framed on what is built, the view would jump with every block, and "then and now" (the lot's first
   morning beside today, from the same eye) could never share one. And nothing may ride in the frame: no prompt,
   badge, counter, modal or sound cue (the delight model, ratified at slot 03). Here the eye is a pure function of
   the lot's side, its height band and its front, and the frame is iso-sink's own picture with only its header
   changed, read by one strict grammar that has no room for anything but polygons.

   THE EYE. iso-sink's viewer stands at the lot's south-east corner (turn 0 draws +y on the left, +x on the right;
   rows run north to south, columns west to east, as anchor's sides do). The front the player set (n, e, s or w) is
   drawn as the near-LEFT face: turn s 0, e 1, n 2, w 3. The lot box (side x side, from the band's bottom to its top)
   projects to X -8n..8n and Y -8 zMax..8n - 8 zMin under iso-sink's X = (x - y) * 8, Y = (x + y) * 4 - z * 8, the
   same for every turn because the footprint is square. The view is that box at two-thirds of its width and of its
   height (FILL 2/3, pencil), centred on it; with FILL 2/3 every number is whole:
     viewBox = [-12n, -2n + 2 zMin - 10 zMax, 24n, 12 (n + zMax - zMin)]
   The eye also carries plat-camera's stamp fields (turn, cut null, window the whole lot), so the first photograph
   is taken from exactly the eye the porch held.

   THE FRAME. frame(picture, lot, front): the lot and front are judged first, then the picture by the iso-picture
   grammar (one header with a whole-number viewBox, cell groups, polygons with whole-number points and a hex fill,
   the close; nothing else), then every point must lie inside the eye. The answer is the picture's own lines under
   the eye's header, so plat-camera's reader takes it unchanged, and framing a frame changes nothing.

   EDGE: porch frames iso-sink's picture of a lot from the lot's own eye and judges that nothing but the picture is
   in it; it does NOT draw the lattice (iso-sink does), decide when the porch rests or wakes (lull does), move the
   light or the season, take a photograph (plat-camera does), or drift the view.

   Zero dependencies. MIT. Node or browser. No clock, no randomness, no network.
*/
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 1;
const FRONTS = Object.freeze({ s: 0, e: 1, n: 2, w: 3 });        // the front drawn as the near-left face
const FILL = Object.freeze([2, 3]);                               // the lot box's share of the view, each way (pencil)
const LIMITS = Object.freeze({ side: 256, z: 1048576 });          // iso-sink's whole-lot window; the band's reach
const EDGE = 'porch frames iso-sink\'s picture of a lot from the lot\'s own eye and judges that nothing but the picture is in it; it does NOT draw the lattice (iso-sink does), decide when the porch rests or wakes (lull does), move the light or the season, take a photograph (plat-camera does), or drift the view.';

function no(reason, at) { return { ok: false, reason, at: at === undefined ? null : at }; }

/* >>> gift-block caller-reader · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* caller-reader: read a caller's JSON-shaped value without running the caller's code. Every value is read once, from
   its own property descriptor (a value behind a getter is no value); a record's own keys must be exactly the ones
   asked for, enumerable or not, and a symbol key is no key; keys come back in UTF-16 code-unit order; a list's length
   must be a safe whole number and the list is read index by index (a hole is no list). A Proxy is outside the promise:
   its traps are the caller's own code and reflection must call them, so whatever they answer is judged like any value,
   and a trap that throws (or a revoked Proxy) is no value, refused at its place by the caller, never thrown.
   Callers walk a map key by key: keys(o), then own(o, k) for each key after its key law holds, so an earlier broken
   law always wins over a later value. Joins: palette-binding (where it was first written, after that Gift's first
   outside read), style-check (whose first outside read hardened it), lattice-lookup. */
const isList = (v) => { try { return Array.isArray(v); } catch (e) { return null; } };   // a revoked Proxy throws: neither
const isObj = (v) => v !== null && typeof v === 'object' && isList(v) === false;
const ABSENT = Symbol('absent');
// A Proxy's traps are the caller's own code, and reflection must call them, so a Proxy is outside the promise that no
// caller code runs: whatever its traps answer is judged like any value, and a trap that throws (or a revoked Proxy)
// is no value, refused at its place, never thrown. For plain objects and arrays no caller code ever runs.
function own(o, k) {   // kills: reader-getter (the descriptor, never o[k])
  let d;
  try { d = Reflect.getOwnPropertyDescriptor(o, k); } catch (e) { return ABSENT; }
  return d !== undefined && 'value' in d ? d.value : ABSENT;
}
// the own string keys of o, enumerable or not, in UTF-16 code-unit order; null when o has a symbol key or cannot be read
function keys(o) {
  let k;
  try { k = Reflect.ownKeys(o); } catch (e) { return null; }   // kills: reader-own-keys (every own key, not Object.keys)
  if (k.some((x) => typeof x !== 'string')) return null;
  return k.slice().sort();
}
// a record: own keys exactly ks, each a plain value; else null
function record(o, ks) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null || k.length !== ks.length || !k.every((x, i) => x === ks[i])) return null;
  const out = {};
  for (const x of ks) { const v = own(o, x); if (v === ABSENT) return null; out[x] = v; }
  return out;
}
// a list of lo..hi entries, its length a safe whole number, read by index; a hole or a getter at an index is no list;
// other own keys are never read
function list(a, lo, hi) {
  if (!isList(a)) return null;
  const n = own(a, 'length');
  if (!Number.isSafeInteger(n) || n < lo || n > hi) return null;   // kills: reader-length (NaN passes both bounds)
  const out = [];
  for (let i = 0; i < n; i++) { const v = own(a, String(i)); if (v === ABSENT) return null; out.push(v); }
  return out;
}
/* <<< gift-block caller-reader <<< */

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

/* >>> gift-block full-write · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* full-write: write a whole answer to stdout, all of it or none of it. Node reports a write to a regular file that
   only partly fit (a full disk, a file-size limit, a quota) as a success and drops the count, so into a regular file
   the bytes are counted here, and an answer that did not all fit is taken back out, but only when the file grew by
   exactly what this run wrote: then nothing that was there before and nothing another writer added is removed.
   Into a pipe or a terminal the answer is one write. A reader that has gone away (EPIPE) is not an error. Any other
   failure to write sets process.exitCode to failCode and says so in one line on stderr, prefixed with name.
   Never throws. The shape is cosine-fold's emit() (the cosine-fold Gift, Plumb v2).
   Joins: cosine-fold's emit() (the same logic, left in place: its bytes are the blessed ones). */
function fullWrite(text, failCode, name) {
  var fs = require("fs"), st = null, said = false;
  function failed(e, kept) {
    if (said || (e && e.code === "EPIPE")) return;
    said = true;
    var what = kept === 0 ? ": nothing was kept" : (kept > 0 ? ": a partial file may remain" : "");
    try { process.stderr.write(name + ": cannot write the whole output (" + ((e && e.code) || "error") + ")" + what + "\n"); } catch (x) {}
    process.exitCode = failCode;
  }
  try { st = fs.fstatSync(1); } catch (x) {}
  if (st && st.isFile()) {
    var buf = Buffer.from(String(text), "utf8"), off = 0;
    try {
      while (off < buf.length) {
        var n = fs.writeSync(1, buf, off, buf.length - off);
        if (!(n > 0)) { var short = new Error("short write"); short.code = "EIO"; throw short; }
        off += n;
      }
    } catch (e) {
      var kept = off;
      try { if (off > 0 && fs.fstatSync(1).size === st.size + off) { fs.ftruncateSync(1, st.size); kept = 0; } } catch (x) {}
      failed(e, kept);
    }
    return;
  }
  process.stdout.on("error", function (e) { failed(e); });
  process.stdout.write(String(text), function (e) { if (e) failed(e); });
}
/* <<< gift-block full-write <<< */

// eye(lot, front) -> {ok: true, front, turn, cut, window, viewBox, fill} or the first broken law: lot-not-record (the
// lot is exactly {side, z}), lot-side (a whole number 1..256), lot-z (two whole numbers, bottom below top, each within
// +-2^20), front-bad (n, e, s or w). The lot is read without running the caller's code (the caller-reader).
function eye(lot, front) {
  const L = record(lot, ['side', 'z']);
  if (L === null) return no('lot-not-record');
  const n = L.side;
  if (!Number.isSafeInteger(n) || n < 1 || n > LIMITS.side) return no('lot-side');
  const z = list(L.z, 2, 2);
  if (z === null || !z.every((v) => Number.isSafeInteger(v) && Math.abs(v) <= LIMITS.z) || !(z[0] < z[1])) return no('lot-z');
  if (typeof front !== 'string' || !Object.prototype.hasOwnProperty.call(FRONTS, front)) return no('front-bad');
  const [zMin, zMax] = z;
  // the lot box in iso-sink's view: X -8n..8n, Y -8 zMax..8n - 8 zMin (the same for every turn)
  const bw = 16 * n, bh = 8 * n + 8 * (zMax - zMin);
  const cx2 = 0, cy2 = 8 * n - 8 * zMin - 8 * zMax;             // the box's centre, doubled
  const [p, q] = FILL;
  const vw = bw * q / p, vh = bh * q / p;                       // whole: bw and bh are multiples of 8, p = 2
  return { ok: true, front, turn: FRONTS[front], cut: null, window: [0, 0, n],
    viewBox: [(cx2 - vw) / 2, (cy2 - vh) / 2, vw, vh], fill: [p, q] };
}

// frame(picture, lot, front) -> {ok: true, svg, eye} or the first broken law: the lot's and the front's (eye's),
// not-a-picture (the iso-picture grammar), picture-outside-eye (at the first point outside the eye's viewBox).
function frame(picture, lot, front) {
  const e = eye(lot, front);
  if (!e.ok) return e;
  const pic = ipRead(picture);
  if (pic === null) return no('not-a-picture');
  const [vx, vy, vw, vh] = e.viewBox;
  for (const poly of pic.polys) for (const [x, y] of poly.pts)
    if (x < vx || x > vx + vw || y < vy || y > vy + vh) return no('picture-outside-eye', [x, y]);
  return { ok: true, svg: [ipHead(vx, vy, vw, vh)].concat(pic.body).join('\n') + '\n', eye: e };
}

const api = { VERSION, FRONTS, FILL, LIMITS, EDGE, eye, frame };

function cli() {
  const HELP = [
    'porch — the Plat\'s porch: a lot framed from its own eye, like a bonsai on its stand (MIT, zero dependencies)',
    '  node porch.js eye   --side N --z LO,HI --front F             the eye, as one JSON line',
    '  node porch.js frame --side N --z LO,HI --front F < view.svg  iso-sink\'s picture, framed from the eye',
    '  F is the lot side the player set as its front: n, e, s or w; it is drawn as the near-left face',
    '  draw the picture with iso-sink at the eye\'s turn: node iso-sink.js --turn T < lot.json > view.svg',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'porch'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  const verb = argv[0], flags = {};
  let ok = (verb === 'eye' || verb === 'frame') && argv.length === 7;
  for (let i = 1; ok && i < argv.length; i += 2) {
    const k = argv[i];
    if (!['--side', '--z', '--front'].includes(k) || k in flags) ok = false; else flags[k] = argv[i + 1];
  }
  if (!ok) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const whole = (s) => (/^-?\d+$/.test(s) ? Number(s) : s);
  const zs = flags['--z'].split(',');
  const lot = { side: whole(flags['--side']), z: zs.length === 2 ? zs.map(whole) : zs };
  let r;
  if (verb === 'eye') r = eye(lot, flags['--front']);
  else {
    let text;
    try { text = require('fs').readFileSync(0, 'utf8'); } catch (e) { text = null; }
    r = frame(text, lot, flags['--front']);
  }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(verb === 'eye' ? JSON.stringify(r) + '\n' : r.svg, 1, 'porch');
}

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts.porch = api; }
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
