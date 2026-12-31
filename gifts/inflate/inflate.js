#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// inflate — opens packed bytes: what's in a gzip, a PNG's hidden text, a PDF's page, one file of a zip. Every one of those is squeezed the same way,
// and a browser will only open it for you behind a promise, or if you bring in a package. This is one file with nothing under it, and it answers at once.
//
//   node inflate.js FILE [--raw] [--most N] > out     zlib and gzip are told apart by their first bytes; --raw for a bare stream
//
//   inflate(bytes)            -> the bytes, or it throws. The shape other tools ask for when they say "pass your own inflate function"
//   inflateRaw(bytes, most)   -> the same for a bare stream, such as one file of a zip
//   open(bytes, { as, most }) -> { ok, as, out, end, how } and never throws: how is null when it's whole, or 'short', 'bad' or 'big'
//
// inflate opens what zlib, gzip and zip pack, and checks its sum where it carries one; it does NOT pack anything, open bzip2, xz, zstd or brotli, use a preset dictionary, or find where the packed bytes begin.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'inflate opens what zlib, gzip and zip pack, and checks its sum where it carries one; it does NOT pack anything, open bzip2, xz, zstd or brotli, use a preset dictionary, or find where the packed bytes begin.';
const LIMITS = Object.freeze({ bytes: 268435456, most: 1073741824 });
const WORDS = Object.freeze({ short: 'it was cut short', bad: 'it is damaged, or not packed this way', big: 'there is more in it than you allowed' });
function no(law) { return { ok: false, law, at: null }; }

// ---- reading the caller's values: the house's caller-reader, stamped from its one source ----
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
// ---- the whole answer on stdout or none of it: the house's full-write, stamped from its one source ----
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
// ---- the inflater itself: the house's own, stamped from its one source ----
/* >>> gift-block inflate · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* inflate: what a deflate stream (RFC 1951) holds, in a browser or Node, with nothing but the bytes, and crc32 beside it for
   the zip, gzip and PNG round it. inflate(bytes, from, max) -> { out, end, how }: how is null for a whole stream, or 'short'
   (cut off: `out` is what came before), 'bad' (damaged) or 'big' (there is more than `max`, and it stopped there). `end` is
   the first byte after the stream. Never throws on any bytes, and never makes more than `max`. It ends the way zlib ends,
   on 30,000 streams whole, cut and damaged. zlib and gzip heads and sums are the caller's to read.
   Joins: the unwrap Gift (where it was written), the inflate Gift (which is this and a door). Three Gifts tell a browser
   to bring its own inflater: ratchet-png-text, ratchet-pdf-text and doc-info. */
const { inflate, crc32 } = (() => {
const LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LEN_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const FAR = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], FAR_BITS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function code16(lengths) {               // a canonical code: how many of each length, and the symbols in order. left > 0 is a code with room in it, < 0 one with too many
  const count = new Uint16Array(16), at = new Uint16Array(16), symbol = new Uint16Array(lengths.length);
  for (const l of lengths) count[l]++;
  let left = 1;
  for (let l = 1; l < 16; l++) { left = left * 2 - count[l]; if (left < 0) break; }
  for (let l = 1; l < 15; l++) at[l + 1] = at[l] + count[l];
  lengths.forEach((l, s) => { if (l) symbol[at[l]++] = s; });
  return { count, symbol, left, total: lengths.length - count[0] };
}
const FIXED = [code16([].concat(Array(144).fill(8), Array(112).fill(9), Array(24).fill(7), Array(8).fill(8))), code16(Array(30).fill(5))];
function inflate(b, from, max) {
  let out = new Uint8Array(Math.min(max + 1, Math.max(1024, 4 * (b.length - from)))), o = 0, i = from, held = 0, bits = 0;
  const END = {}, BAD = {}, OVER = {};
  const room = (n) => { if (o + n <= out.length) return; const more = new Uint8Array(Math.max(o + n, 2 * out.length)); more.set(out); out = more; };
  const take = (n) => { while (bits < n) { if (i >= b.length) throw END; held |= b[i++] << bits; bits += 8; } const v = held & ((1 << n) - 1); held >>>= n; bits -= n; return v; };
  const next = (h) => {
    let c = 0, first = 0, index = 0;
    for (let l = 1; l < 16; l++) { c |= take(1); const n = h.count[l]; if (c - n < first) return h.symbol[index + (c - first)]; index += n; if (index >= h.total) break; first = first + n << 1; c <<= 1; }
    throw BAD;
  };
  const put = (c) => { if (o >= max) throw OVER; room(1); out[o++] = c; };
  let how = null;
  try {
    for (let last = 0; !last;) {
      last = take(1);
      const kind = take(2);
      if (kind === 3) throw BAD;
      if (kind === 0) {
        held = 0; bits = 0;
        if (i + 4 > b.length) { i = b.length; throw END; }
        const n = b[i] | b[i + 1] << 8;
        if ((n ^ 0xffff) !== (b[i + 2] | b[i + 3] << 8)) throw BAD;
        i += 4;
        for (let k = 0; k < n; k++) { if (i >= b.length) throw END; put(b[i++]); }
        continue;
      }
      let [lens, fars] = FIXED;
      if (kind === 2) {
        const nl = take(5) + 257, nd = take(5) + 1, nc = take(4) + 4, lengths = Array(19).fill(0);
        if (nl > 286 || nd > 30) throw BAD;
        for (let k = 0; k < nc; k++) lengths[ORDER[k]] = take(3);
        const h = code16(lengths), all = [];
        if (h.left !== 0 && h.total) throw BAD;
        while (all.length < nl + nd) {
          const s = h.total ? next(h) : take(1) * 0;                                    // a code with no lengths at all: zlib reads a nought for every bit
          if (s < 16) { all.push(s); continue; }
          const v = s === 16 ? all[all.length - 1] : 0, n = s === 16 ? 3 + take(2) : s === 17 ? 3 + take(3) : 11 + take(7);
          if (v === undefined || all.length + n > nl + nd) throw BAD;                                          // a repeat of nothing, or lengths past their count
          for (let k = 0; k < n; k++) all.push(v);
        }
        if (!all[256]) throw BAD;
        lens = code16(all.slice(0, nl)); fars = code16(all.slice(nl));
        for (const [h2, n] of [[lens, nl], [fars, nd]]) if (h2.left < 0 || (h2.left > 0 && h2.total && n !== h2.count[0] + h2.count[1])) throw BAD;
      }
      for (;;) {
        const s = next(lens);
        if (s < 256) { put(s); continue; }
        if (s === 256) break;
        if (s > 285) throw BAD;
        const n = LEN[s - 257] + take(LEN_BITS[s - 257]), f = next(fars);
        if (f > 29) throw BAD;
        const far = FAR[f] + take(FAR_BITS[f]);
        if (far > o) throw BAD;
        for (let k = 0; k < n; k++) put(out[o - far]);
      }
    }
  } catch (e) { how = e === END ? 'short' : e === BAD ? 'bad' : e === OVER ? 'big' : null; if (how === null) throw e; }
  return { out: out.subarray(0, o), end: i, how };
}
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n; });
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; }
return { inflate, crc32 };
})();
/* <<< gift-block inflate <<< */
const theInflater = inflate;             // the block's, under a name of its own: the one below is the door
const u16 = (b, i) => b[i] | b[i + 1] << 8, u32 = (b, i) => (u16(b, i) | u16(b, i + 2) << 16) >>> 0;
function adler32(b) {
  let x = 1, y = 0;
  for (let i = 0; i < b.length;) { const e = Math.min(b.length, i + 3000); for (; i < e; i++) { x += b[i]; y += x; } x %= 65521; y %= 65521; }
  return (y * 65536 + x) >>> 0;
}
const KINDS = ['gzip', 'zlib', 'raw'];
const isZlib = (b) => b.length > 1 && (b[0] & 15) === 8 && b[0] >> 4 < 8 && (b[0] << 8 | b[1]) % 31 === 0;
// where a gzip's bytes begin (RFC 1952): a number, or 'short' or 'bad'
function gzipHead(b) {
  if (b.length < 10) return [0x1f, 0x8b, 8].every((c, i) => i >= b.length || b[i] === c) ? 'short' : 'bad';
  if (b[0] !== 0x1f || b[1] !== 0x8b || b[2] !== 8 || b[3] & 0xe0) return 'bad';
  let i = 10;
  if (b[3] & 4) { if (i + 2 > b.length || i + 2 + u16(b, i) > b.length) return 'short'; i += 2 + u16(b, i); }
  for (const bit of [8, 16]) if (b[3] & bit) { while (i < b.length && b[i] !== 0) i++; if (i++ >= b.length) return 'short'; }
  if (b[3] & 2) { if (i + 2 > b.length) return 'short'; if (u16(b, i) !== (crc32(b.subarray(0, i)) & 0xffff)) return 'bad'; i += 2; }
  return i;
}
function unpack(b, as, most) {
  const none = (how) => ({ ok: true, as, out: new Uint8Array(0), end: 0, how });
  let from = 0;
  if (as === 'gzip') { from = gzipHead(b); if (typeof from === 'string') return none(from); }
  if (as === 'zlib') { if (b.length < 2) return none('short'); if (!isZlib(b) || b[1] & 32) return none('bad'); from = 2; }
  const r = theInflater(b, from, most), tail = { gzip: 8, zlib: 4, raw: 0 }[as];
  if (r.how !== null) return { ok: true, as, out: r.how === 'bad' ? new Uint8Array(0) : r.out, end: 0, how: r.how };
  if (r.end + tail > b.length) return { ok: true, as, out: r.out, end: 0, how: 'short' };
  if (as === 'gzip' && (u32(b, r.end) !== crc32(r.out) || u32(b, r.end + 4) !== r.out.length >>> 0)) return none('bad');
  if (as === 'zlib' && (b[r.end] * 16777216 + (b[r.end + 1] << 16 | b[r.end + 2] << 8 | b[r.end + 3])) !== adler32(r.out)) return none('bad');
  return { ok: true, as, out: r.out, end: r.end + tail, how: null };
}
// everything it can say about packed bytes. `end` is the first byte after them, 0 unless they were whole
function open(bytes, options) {
  if (!(bytes instanceof Uint8Array) || bytes.length > LIMITS.bytes) return no('bytes');
  let as = 'auto', most = 268435456;
  if (options !== undefined) {
    const k = isObj(options) ? keys(options) : null;
    if (k === null || k.some((x) => x !== 'as' && x !== 'most')) return no('options');
    if (k.includes('as')) { as = own(options, 'as'); if (as !== 'auto' && !KINDS.includes(as)) return no('as'); }
    if (k.includes('most')) { most = own(options, 'most'); if (!Number.isSafeInteger(most) || most < 0 || most > LIMITS.most) return no('most'); }
  }
  if (as === 'auto') as = bytes[0] === 0x1f && bytes[1] === 0x8b ? 'gzip' : isZlib(bytes) ? 'zlib' : 'raw';
  return unpack(bytes, as, most);
}
function orThrow(r, all, length) {
  if (!r.ok) throw new TypeError('inflate: ' + (r.law === 'bytes' ? 'it takes a Uint8Array of at most ' + LIMITS.bytes + ' bytes' : 'the ' + r.law + ' it was given will not do'));
  if (r.how !== null) throw new RangeError('inflate: ' + WORDS[r.how]);
  if (all && r.end !== length) throw new RangeError('inflate: ' + (length - r.end) + ' bytes were left over after the end');
  return r.out;
}
// the two shapes other tools ask for. Bytes in, bytes out, whole or not at all
const door = (bytes, most) => orThrow(open(bytes, most === undefined ? undefined : { most }));
const inflateRaw = (bytes, most) => orThrow(open(bytes, most === undefined ? { as: 'raw' } : { as: 'raw', most }), true, bytes instanceof Uint8Array ? bytes.length : 0);

const api = { inflate: door, inflateRaw, open, crc32, adler32, LIMITS, WORDS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['inflate'] = api; }

function cli() {
  const HELP = [
    'inflate ' + VERSION + ' — opens packed bytes (MIT, zero dependencies)',
    '  node inflate.js FILE [--raw] [--most N] > out     FILE may be - for standard input',
    '      a gzip or a zlib stream is known by its first bytes; --raw for a bare stream, such as one file of a zip',
    '      --most N stops at N bytes (268435456 when left out)',
    '  exit 0 opened · 3 refused, with why in one JSON line on stderr and nothing on stdout · 2 usage · 5 the answer could not be written',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2), options = {};
  if (argv[0] === '--help' || argv[0] === '-h') { process.exitCode = 0; fullWrite(HELP + '\n', 5, 'inflate'); return; }
  let file = null, fine = true;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--raw') options.as = 'raw';
    else if (argv[i] === '--most' && /^[0-9]{1,10}$/.test(argv[i + 1] || '')) options.most = Number(argv[++i]);
    else if (file === null && (argv[i] === '-' || argv[i][0] !== '-')) file = argv[i];
    else fine = false;
  }
  if (file === null || !fine) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const fs = require('fs');
  let b;
  const refuse = (law, said) => { process.stderr.write(JSON.stringify({ ok: false, law, at: null, said }) + '\n'); process.exitCode = 3; };
  try { b = fs.readFileSync(file === '-' ? 0 : file); } catch (e) { return refuse('unreadable', 'the file could not be read'); }
  const r = open(b, options);
  if (!r.ok) return refuse(r.law, 'the ' + r.law + ' it was given will not do');
  if (r.how !== null) return refuse(r.how, WORDS[r.how]);
  process.exitCode = 0;
  try { for (let o = 0; o < r.out.length;) o += fs.writeSync(1, r.out, o, r.out.length - o); } catch (e) { if (e.code !== 'EPIPE') { process.stderr.write('inflate: cannot write the whole output (' + e.code + ')\n'); process.exitCode = 5; } }
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
