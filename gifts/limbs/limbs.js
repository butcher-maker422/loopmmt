#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// limbs — grows one limb into many finer ones, each as thick as it ought to be.
//
//   node limbs.js at CASE.json   CASE {"from": [x, y, z], "way": [x, y, z], "thick": 0.3} and any of sides, orders, share, power, shorter, bare, spread, bend, lift, flat, loose, seed, least, most
//
// EDGE: limbs says where every finer limb goes and how thick it is; it does NOT draw them, and it doesn't know any real kind of tree.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'limbs says where every finer limb goes and how thick it is; it does NOT draw them, and it doesn\'t know any real kind of tree.';
const HELP = 'limbs' + ' ' + VERSION + ' — grows one limb into many finer ones, each as thick as it ought to be.' + '\n\n' + ''.replace(/~/g, '\n') + '  node limbs.js at CASE.json\n\nCASE   ' + '{"from": [x, y, z], "way": [x, y, z], "thick": 0.3} and any of sides, orders, share, power, shorter, bare, spread, bend, lift, flat, loose, seed, least, most' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const USUAL = { sides: 4, orders: 2, share: 0.3, power: 2, shorter: 0.75, bare: 0.2, spread: 50, bend: 0.12, lift: 0, flat: false, loose: 0, seed: 1, least: 0, most: 2000 };
const UP = [0, 1, 0], GOLD = Math.PI * (3 - Math.sqrt(5)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return v.map((q) => q / l); };
// its own dice, so it's one file with nothing to fetch. For dice a whole game shares, keyed-stream is the Gift to use
function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// limbs({from, way, thick, ...}) -> {pieces: [{a, b, thick: [at a, at b], order, of}, ...], cut}. y is up
//   from, way: where the limb starts, and which way it goes, as long as it is long        thick: how thick it is where it starts
//   sides: how many come off each limb      orders: how many times over      spread: how far off its line one leaves, in degrees      flat: level with the ground, left and right by turns, like a hemlock's. Otherwise all the way round
//   share: how much of the limb goes into each one that leaves, 0.5 for an even fork      power: Leonardo's, 2. In rivers and veins it's nearer 3
//   shorter: how long one is, beside what's left of the limb it's on      bare: how much of a limb is clear before its first      bend: how far it leans away from what just left      lift: how fast it turns up. Less than nothing, and it hangs
//   loose: 0 every fork alike, 1 none      seed: which one      least: thinner than this and it doesn't fork      most: how many pieces at the most. The big ones are made first, and `cut` says if any were left off
//   a piece: `order` 0 is the limb itself, 1 came off that. `of` is the number of the piece it grew from, -1 for the first
function limbs(given) {
  const o = Object.assign({}, USUAL, given), roll = dice(o.seed), all = [], long = Math.hypot(...o.way), line = [{ from: o.from.slice(), d: unit(o.way), long, thick: o.thick, order: 0, of: -1 }], open = o.spread * Math.PI / 180; let cut = false;
  for (let q = 0; q < line.length; q++) {
    const L = line[q], n = L.order < o.orders && L.thick >= o.least ? o.sides : 0; if (all.length + n + 1 > o.most) { cut = true; break; }
    let p = L.from, d = L.d, t = L.thick, at0 = 0, last = L.of; const first = o.loose ? roll() * 2 * Math.PI * o.loose : 0;
    for (let i = 0; i <= n; i++) {
      const k = i + 1, at1 = i === n ? 1 : o.bare + (1 - o.bare) * k / (n + 1), far = (at1 - at0) * L.long, b = p.map((v, j) => v + d[j] * far); all.push({ a: p, b, thick: [t, i === n ? 0 : t], order: L.order, of: last }); last = all.length - 1; p = b; at0 = at1; if (i === n) break;
      // which way the next one leaves: straight out from the limb, level if it's flat
      let h = cross(d, UP); h = Math.hypot(...h) < 1e-9 ? [1, 0, 0] : unit(h); const e = cross(h, d), turn = first + k * GOLD, u = o.flat ? h.map((v) => v * (k % 2 ? -1 : 1)) : h.map((v, j) => v * Math.cos(turn) + e[j] * Math.sin(turn));
      const wide = open * (o.loose ? 1 + o.loose * (roll() - 0.5) : 1), len = (1 - at1) * L.long * o.shorter * (o.loose ? 1 - 0.5 * o.loose * roll() : 1);
      line.push({ from: b, d: d.map((v, j) => v * Math.cos(wide) + u[j] * Math.sin(wide)), long: len, thick: t * o.share ** (1 / o.power), order: L.order + 1, of: last });
      t *= (1 - o.share) ** (1 / o.power); d = unit(d.map((v, j) => v - u[j] * o.bend + UP[j] * o.lift));
    }
  }
  return { pieces: all, cut };
}
const num = (x) => typeof x === 'number' && Number.isFinite(x), three = (v) => Array.isArray(v) && v.length === 3 && v.every(num), count = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, part = (x, a, b) => num(x) && x >= a && x <= b;
const LAWS = { sides: (x) => count(x, 0, 50), orders: (x) => count(x, 0, 12), share: (x) => part(x, 0.001, 0.999), power: (x) => part(x, 0.5, 10), shorter: (x) => part(x, 0.001, 1), bare: (x) => part(x, 0, 0.99), spread: (x) => part(x, 0, 180), bend: (x) => part(x, 0, 0.9), lift: (x) => part(x, -0.9, 0.9), flat: (x) => typeof x === 'boolean', loose: (x) => part(x, 0, 1), seed: (x) => count(x, 0, 4294967295), least: (x) => num(x) && x >= 0, most: (x) => count(x, 1, 1000000) };
// at(case) -> {ok, pieces, cut, tips}: the same, to a millionth. `tips`: how many ends there are
function at(c) {
  if (c === null || typeof c !== 'object' || Array.isArray(c)) return no('case'); if (!three(c.from)) return no('from'); if (!three(c.way) || !(Math.hypot(...c.way) > 1e-9)) return no('way'); if (!num(c.thick) || c.thick <= 0) return no('thick');
  for (const k of Object.keys(c)) { if (k === 'from' || k === 'way' || k === 'thick') continue; if (!Object.hasOwn(LAWS, k)) return no('unknown'); if (!LAWS[k](c[k])) return no(k); }
  const six = (v) => Math.round(v * 1e6) / 1e6 + 0, got = limbs(c); return { ok: true, pieces: got.pieces.map((p) => ({ a: p.a.map(six), b: p.b.map(six), thick: p.thick.map(six), order: p.order, of: p.of })), cut: got.cut, tips: got.pieces.filter((p) => p.thick[1] === 0).length };
}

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
function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, limbs, at, USUAL };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['limbs'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'limbs'); }
})();
