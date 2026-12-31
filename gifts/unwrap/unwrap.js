#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// unwrap — every text a file can be read as. You search a folder for a password and find nothing, because the password is in base64, or in a zip, or
// in a web page that cut it in half with a bold tag. Hand unwrap the file's bytes and it gives back every reading it can reach: the plain one, the wide
// letters, what the base64, hex and percent runs spell, each file inside a zip, a tar or a gzip, and those again, a few layers down. Beside each text
// go the same words as a person would read them, with the tags out, the codes spelled, the invisible letters gone and the lines run together. And it
// names every part it could not open, so "found nothing" and "couldn't look" are never the same answer.
//
//   node unwrap.js look FILE 'PATTERN' [--show]   search every reading. exit 0 nothing there, all of it read · 1 found · 4 nothing found, but part stayed shut
//   node unwrap.js read FILE [--text]             list the readings and what stayed shut, as one JSON line
//
// unwrap gives every reading of a file it knows how to reach, and names each part it could not open; it does NOT unlock anything, read pictures or sound, put back together a text somebody cut up on purpose, or say what any of it means.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'unwrap gives every reading of a file it knows how to reach, and names each part it could not open; it does NOT unlock anything, read pictures or sound, put back together a text somebody cut up on purpose, or say what any of it means.';
const LIMITS = Object.freeze({ bytes: 268435456, deepest: 8, most: 1073741824, finds: 100000 });
const WHY = Object.freeze({
  locked: 'a locked file', packing: "a packing it doesn't know", bad: "wouldn't open", short: 'cut short', deep: 'wrapped deeper than it will look', big: 'more than it will open',
  zip64: 'a zip too large for it', '7z': 'a 7z archive', rar: 'a rar archive', pdf: "a PDF's streams", bzip2: 'a bzip2', xz: 'an xz', zstd: 'a zstd', openssl: 'something locked by openssl', age: 'something locked by age',
});
const LEAST = 16;                        // a run that spells less than this is not worth calling a text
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
// ---- canonical JSON of a plain value: the house's plain-canonical, stamped from its one source ----
/* >>> gift-block plain-canonical · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* plain-canonical: canonical JSON of a plain value, read without running the caller's code. Needs the caller-reader
   block above it (isList, isObj, own, keys, ABSENT). Every value is read once from its own property descriptor; a
   record's keys are all its own string keys, enumerable or not, in UTF-16 code-unit order; a list is read index by
   index under a safe whole-number length. Anything that is not plain JSON — a value behind a getter, a symbol key, a
   hole, a number that is not finite, a function, a nesting past 256, a Proxy whose trap throws — makes the answer
   null, never a throw and never a guess. A gift's own answers are plain, so they always serialize. Joins: use-map and
   roof-plan (written after use-map's first outside read, finding 1: the exported serializer ran a caller's getter,
   map method and species). */
function canonical(v) { return plainCanon(v, 0); }
function plainCanon(v, depth) {
  if (depth > 256) return null;
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') return Number.isFinite(v) ? JSON.stringify(v) : null;
  if (isList(v) === true) {
    const n = own(v, 'length');
    if (!Number.isSafeInteger(n) || n < 0) return null;
    const parts = [];
    for (let i = 0; i < n; i++) {
      const x = own(v, String(i));
      const s = x === ABSENT ? null : plainCanon(x, depth + 1);
      if (s === null) return null;
      parts.push(s);
    }
    return '[' + parts.join(',') + ']';
  }
  if (isObj(v)) {
    const k = keys(v);
    if (k === null) return null;
    const parts = [];
    for (const key of k) {
      const x = own(v, key);
      const s = x === ABSENT ? null : plainCanon(x, depth + 1);
      if (s === null) return null;
      parts.push(JSON.stringify(key) + ':' + s);
    }
    return '{' + parts.join(',') + '}';
  }
  return null;
}
/* <<< gift-block plain-canonical <<< */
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

// ---- the same words, as a person would read them ----
const TAG = /<[^<>]{1,2000}>/g;
const APART = /^<\/?(?:w:)?(?:p|br|div|li|tr|td|th|h[1-6]|tab|pre|table|ul|ol|title|option)(?![A-Za-z0-9_])/i;   // a tag that ends a line leaves a line's end behind
const NAMED = {
  Tab: '\t', NewLine: '\n', excl: '!', quot: '"', QUOT: '"', num: '#', dollar: '$', percnt: '%', amp: '&', AMP: '&', apos: "'", lpar: '(', rpar: ')', ast: '*', midast: '*', plus: '+', comma: ',', period: '.', sol: '/',
  colon: ':', semi: ';', lt: '<', LT: '<', equals: '=', gt: '>', GT: '>', quest: '?', commat: '@', lsqb: '[', lbrack: '[', bsol: '\\', rsqb: ']', rbrack: ']', Hat: '^', lowbar: '_', UnderBar: '_', grave: '`',
  DiacriticalGrave: '`', lcub: '{', lbrace: '{', verbar: '|', vert: '|', VerticalLine: '|', rcub: '}', rbrace: '}',
};
// what draws nothing: Unicode's own list of the letters a page may ignore, and the C1 controls
const UNSEEN = /[\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb\u{1bca0}-\u{1bca3}\u{1d173}-\u{1d17a}\u{e0000}-\u{e0fff}]/gu;
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
const code = (whole, n) => (n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : whole);
const STEPS = [
  ['tags', (t) => t.replace(TAG, (m) => (APART.test(m) ? '\n' : ''))],
  ['codes', (t) => t.replace(/\\u([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(LONE, '\ufffd')
    .replace(/&#([0-9]{1,7});?|&#[xX]([0-9A-Fa-f]{1,6});?|&([A-Za-z]{2,16});/g, (m, d, h, name) => (name ? (Object.prototype.hasOwnProperty.call(NAMED, name) ? NAMED[name] : m) : code(m, d ? parseInt(d, 10) : parseInt(h, 16))))],
  ['soft breaks', (t) => (/=\r?\n/.test(t) ? t.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (m, h) => { const n = parseInt(h, 16); return n >= 32 && n < 127 ? String.fromCharCode(n) : m; }) : t)],
  ['unseen letters', (t) => t.replace(UNSEEN, '')],
];
// each line run into the next, a pair at a time: joined all at once, a word runs into whatever came after it
function trim(x) { let i = past(x, 0, SPACE), e = x.length; while (e > i && x.charCodeAt(e - 1) < 128 && SPACE[x.charCodeAt(e - 1)]) e--; return x.slice(i, e); }
function joined(t) {
  const lines = t.split('\n').map(trim).filter((x) => x.length);
  return lines.length > 1 ? lines.slice(1).map((x, i) => lines[i] + x).join('\n') : t;
}
function respelled(t) {
  const out = [], by = [];
  let plain = t;
  for (const [name, step] of STEPS) { const next = step(plain); if (next !== plain) { by.push(name); plain = next; } }
  if (by.length) out.push({ by: by.slice(), text: plain });
  const run = joined(plain);
  if (run !== plain) out.push({ by: by.concat('lines'), text: run });
  return out;
}

// ---- letters with zeros between them: UTF-16 and UTF-32, wherever in a file they start ----
const seen = (c) => (c >= 32 && c < 127) || c === 9 || c === 10 || c === 13;
const WIDE = [['utf-32le', 4, 0], ['utf-32be', 4, 3], ['utf-16le', 2, 0], ['utf-16be', 2, 1]];
function wideRun(b, i, step, at) {
  let n = 0;
  for (; i + (n + 1) * step <= b.length; n++) for (let k = 0; k < step; k++) { const c = b[i + n * step + k]; if (k === at ? !seen(c) : c !== 0) return n; }
  return n;
}
function wide(b) {
  const got = WIDE.map(() => []);
  if (b.indexOf(0) < 0) return got;
  for (let i = 0; i + 2 * LEAST <= b.length;) {
    let took = 0;
    for (let w = 0; w < WIDE.length && !took; w++) {
      const [, step, at] = WIDE[w], n = wideRun(b, i, step, at);
      if (n >= LEAST) { let s = ''; for (let k = 0; k < n; k++) s += String.fromCharCode(b[i + k * step + at]); got[w].push(s); took = n * step; }
    }
    i += took || 1;
  }
  return got;
}

// ---- runs that spell something else ----
// Read a letter at a time and never by a pattern: a pattern over one line of a few million letters runs a browser out of room, or out of the afternoon.
const cls = (letters) => { const c = new Uint8Array(128); for (const x of letters) c[x.charCodeAt(0)] = 1; return c; };
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const B64 = cls(ALNUM + '+/-_'), HEX = cls('0123456789abcdefABCDEF'), PERCENT = cls(ALNUM + '%+&=/:?_.~-'), LEAD = cls(' \t>"\''), QUOTE = cls('"\''), TAIL = cls(' \t\\,'), TAIL2 = cls(' \t"\'\\,+'), SPACE = cls(' \t\r');
const past = (t, i, c) => { for (let k; i < t.length && (k = t.charCodeAt(i)) < 128 && c[k];) i++; return i; };
const stretches = (t, c, least) => { const out = []; for (let i = 0; i < t.length;) { const e = past(t, i, c); if (e - i >= least) out.push(t.slice(i, e)); i = e + 1; } return out; };
const LETTER = new Int16Array(128).fill(-1);
Array.from(ALNUM + '+/').forEach((c, i) => { LETTER[c.charCodeAt(0)] = i; });
LETTER[45] = 62; LETTER[95] = 63;        // the web's - and _
function lineOf64(line) {                // the base64 on a line that holds nothing else: quoting and the marks that join lines may stand round it
  const from = past(line, 0, LEAD), run = past(line, from, B64);
  if (run === from) return null;
  let e = run;
  while (e < line.length && e < run + 2 && line[e] === '=') e++;
  let i = past(line, e, TAIL);
  if (i < line.length && past(line, i, QUOTE) > i) i = past(line, i, TAIL2);
  return i === line.length ? line.slice(from, e) : null;
}
function base64Runs(t) {
  const out = [];
  let block = [];
  for (const line of t.split('\n').concat('')) {
    const m = lineOf64(line.endsWith('\r') ? line.slice(0, -1) : line);
    if (m !== null && m.replace(/=+$/, '').length >= LEAST) { block.push(m); if (!m.endsWith('=')) continue; }
    else if (m !== null && block.length && (block.join('').length + m.length) % 4 === 0) block.push(m);       // the last row is as short as it comes out: it belongs when it makes the count
    if (block.length > 1) out.push(block.join(''));     // lines of nothing else, joined as they were wrapped
    block = [];
  }
  return out.concat(stretches(t, B64, 22));
}
function base64(run, skip) {
  let n = run.replace(/=+$/, '').length - skip;
  if (n % 4 === 1) n--;
  const out = new Uint8Array(Math.floor(n * 3 / 4));
  let bits = 0, held = 0, o = 0;
  for (let i = 0; i < n; i++) { held = (held << 6 | LETTER[run.charCodeAt(skip + i)]) & 0xffffff; bits += 6; if (bits >= 8) { bits -= 8; out[o++] = held >> bits & 255; } }
  return out;
}
function hex(run) { const out = new Uint8Array(run.length >> 1); for (let i = 0; i < out.length; i++) out[i] = parseInt(run.substr(2 * i, 2), 16); return out; }
function percent(run) {
  const out = [];
  for (let i = 0; i < run.length; i++) { const h = run[i] === '%' && /^[0-9A-Fa-f]{2}/.exec(run.substr(i + 1, 2)); if (h) { out.push(parseInt(h[0], 16)); i += 2; } else out.push(run.charCodeAt(i)); }
  return Uint8Array.from(out);
}

// ---- what a file is, by its first bytes ----
const starts = (b, sign) => { for (let i = 0; i < sign.length; i++) if (b[i] !== sign[i]) return false; return true; };
const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));
const SHUT = [['7z', [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]], ['rar', [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07]], ['pdf', ascii('%PDF-')], ['bzip2', ascii('BZh')], ['xz', [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0]],
  ['zstd', [0x28, 0xb5, 0x2f, 0xfd]], ['openssl', ascii('Salted__')], ['age', ascii('age-encryption.org/v1')]];
const shutKind = (b) => { const k = SHUT.find(([, sign]) => starts(b, sign)); return k ? k[0] : null; };
const USTAR = ascii('ustar');
function opens(b) {
  if (starts(b, [0x50, 0x4b, 3, 4]) || starts(b, [0x50, 0x4b, 5, 6])) return zip;
  if (starts(b, [0x1f, 0x8b])) return gzip;
  return b.length > 262 && starts(b.subarray(257), USTAR) ? tar : null;
}
function worth(b) {
  if (b.length < LEAST) return false;
  let n = 0;
  for (let i = 0; i < b.length; i++) { n = seen(b[i]) ? n + 1 : 0; if (n >= LEAST) return true; }
  return opens(b) !== null || shutKind(b) !== null || wide(b).some((x) => x.length);
}

// ---- inflate (RFC 1951): the house's own, stamped from its one source ----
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
const u16 = (b, i) => b[i] | b[i + 1] << 8, u32 = (b, i) => (u16(b, i) | u16(b, i + 2) << 16) >>> 0;

// ---- archives: each says what is inside to `inner(by, bytes)`, and what it could not open to `shut(by, why)` ----
function gzip(b, w) {
  const by = ['gzip'];
  let i = 10;
  const flags = b[3], need = (n) => i + n > b.length, text = () => { while (i < b.length && b[i] !== 0) i++; if (i >= b.length) return false; i++; return true; };
  if (b.length < 10) return w.shut(by, 'short');
  if (b[2] !== 8 || flags & 0xe0) return w.shut(by, 'bad');
  if (flags & 4) { if (need(2) || need(2 + u16(b, i))) return w.shut(by, 'short'); i += 2 + u16(b, i); }
  if (flags & 8 && !text()) return w.shut(by, 'short');
  if (flags & 16 && !text()) return w.shut(by, 'short');
  if (flags & 2) { if (need(2)) return w.shut(by, 'short'); if (u16(b, i) !== (crc32(b.subarray(0, i)) & 0xffff)) return w.shut(by, 'bad'); i += 2; }
  const r = inflate(b, i, w.left());
  if (r.how === 'bad' || r.how === 'big') return w.shut(by, r.how);
  if (r.how === 'short' || r.end + 8 > b.length) { w.shut(by, 'short'); return w.inner(by, r.out); }
  if (u32(b, r.end) !== crc32(r.out) || u32(b, r.end + 4) !== r.out.length >>> 0) return w.shut(by, 'bad');
  w.inner(by, r.out);
  const rest = b.subarray(r.end + 8);
  if (rest.some((c) => c !== 0)) w.inner(['after the gzip'], rest);
}
function zip(b, w) {
  let e = b.length - 22;
  for (const stop = Math.max(0, b.length - 22 - 65535); e >= stop; e--) if (starts(b.subarray(e), [0x50, 0x4b, 5, 6]) && e + 22 + u16(b, e + 20) === b.length) break;
  if (e < 0 || !starts(b.subarray(e), [0x50, 0x4b, 5, 6])) return w.shut(['zip'], 'bad');
  const n = u16(b, e + 10), size = u32(b, e + 12), at = u32(b, e + 16);
  if (n === 0xffff || size === 0xffffffff || at === 0xffffffff) return w.shut(['zip'], 'zip64');
  let i = e - size;
  const shift = i - at;                  // bytes put in front of a zip move everything in it
  if (i < 0 || shift < 0) return w.shut(['zip'], 'bad');
  for (let k = 0; k < n; k++) {
    if (i + 46 > e || !starts(b.subarray(i), [0x50, 0x4b, 1, 2])) return w.shut(['zip'], 'bad');
    const flags = u16(b, i + 8), how = u16(b, i + 10), sum = u32(b, i + 16), packed = u32(b, i + 20), full = u32(b, i + 24), nl = u16(b, i + 28), h = u32(b, i + 42) + shift;
    const name = utf8(b.subarray(i + 46, i + 46 + nl)), by = ['zip:' + name];
    i += 46 + nl + u16(b, i + 30) + u16(b, i + 32);
    if (name.endsWith('/')) continue;
    if (flags & 1) { w.shut(by, 'locked'); continue; }
    if (how !== 0 && how !== 8) { w.shut(by, 'packing'); continue; }
    const d = h + 30 <= b.length && starts(b.subarray(h), [0x50, 0x4b, 3, 4]) ? h + 30 + u16(b, h + 26) + u16(b, h + 28) : Infinity;
    if (d + packed > b.length) { w.shut(by, 'bad'); continue; }
    const body = b.subarray(d, d + packed), r = how === 8 ? inflate(body, 0, w.left()) : { out: body, how: null };
    if (r.how === 'big') { w.shut(by, 'big'); continue; }
    if (r.how !== null || r.out.length !== full || crc32(r.out) !== sum) { w.shut(by, 'bad'); continue; }
    w.inner(by, r.out);
  }
}
function tar(b, w) {
  const word = (h, from, to) => { let e = from; while (e < to && h[e] !== 0) e++; return utf8(h.subarray(from, e)); };
  const octal = (h, from, to) => { const s = word(h, from, to).replace(/^ +| +$/g, ''); return /^[0-7]*$/.test(s) ? parseInt(s || '0', 8) : NaN; };
  let long = null;
  for (let i = 0; i < b.length;) {
    const h = b.subarray(i, i + 512);
    if (h.every((c) => c === 0)) return;
    if (h.length < 512) return w.shut(['tar'], 'short');
    let sum = 0;
    for (let k = 0; k < 512; k++) sum += k >= 148 && k < 156 ? 32 : h[k];
    const size = octal(h, 124, 136), kind = String.fromCharCode(h[156]);
    if (octal(h, 148, 156) !== sum || !(size >= 0)) return w.shut(['tar'], 'bad');
    i += 512;
    if ('123456'.includes(kind)) { long = null; continue; }                      // a link, a folder, a device: no bytes of its own
    const body = b.subarray(i, i + size);
    if (kind === 'L') long = word(body, 0, body.length);
    else if (kind === 'x') { const m = /(?:^|\n)[0-9]+ path=([^\n]*)\n/.exec(utf8(body)); if (m) long = m[1]; }
    else if (kind === '0' || kind === '\0' || kind === '7') {
      const prefix = h[262] === 0 ? word(h, 345, 500) : '';
      w.inner(['tar:' + (long !== null ? long : (prefix ? prefix + '/' : '') + word(h, 0, 100))], body);
      long = null;
    }
    if (body.length < size) return w.shut(['tar'], 'short');
    i += Math.ceil(size / 512) * 512;
  }
}

// ---- the walk ----
const utf8 = (b) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(b);
function walk(bytes, deepest, most) {
  const readings = [], shut = [], told = new Set();
  let left = most;
  const say = (by, why) => { const k = JSON.stringify([by, why]); if (!told.has(k)) { told.add(k); shut.push({ by, why: WHY[why] }); } };
  function runs(t, by, depth) {
    const found = [];
    for (const run of base64Runs(t)) for (let skip = 0; skip < 4; skip++) found.push(['base64', base64(run, skip)]);        // a run glued to the word before it starts off the beat
    for (const run of stretches(t, HEX, 32)) found.push(['hex', hex(run)]);
    for (const run of stretches(t, PERCENT, 16)) if (/%[0-9A-Fa-f]{2}/.test(run)) found.push(['percent', percent(run)]);
    for (const [name, b] of found) if (worth(b)) spend(by.concat(name), b, depth);
  }
  function spend(by, b, depth) {
    if (depth >= deepest) return say(by, 'deep');
    if (b.length > left) return say(by, 'big');
    left -= b.length;
    open(b, by, depth + 1);
  }
  function text(t, by, depth) {
    readings.push({ by, text: t });
    for (const r of respelled(t)) readings.push({ by: by.concat(r.by), text: r.text });
    runs(t, by, depth);
  }
  function open(b, by, depth) {
    text(utf8(b), by, depth);
    wide(b).forEach((got, w) => { if (got.length) text(got.join('\n'), by.concat(WIDE[w][0]), depth); });
    const kind = shutKind(b), door = opens(b);
    if (kind) say(by, kind);
    if (!door) return;
    if (depth >= deepest) return say(by, 'deep');
    door(b, { left: () => left, shut: (inner, why) => say(by.concat(inner), why), inner: (inner, got) => { if (got.length) spend(by.concat(inner), got, depth); } });
  }
  open(bytes, [], 0);
  return { readings, shut };
}
function asked(bytes, options) {
  if (!(bytes instanceof Uint8Array) || bytes.length > LIMITS.bytes) return no('bytes');
  let deepest = 3, most = 67108864;
  if (options !== undefined) {
    const k = isObj(options) ? keys(options) : null;
    if (k === null || k.some((x) => x !== 'deepest' && x !== 'most')) return no('options');
    if (k.includes('deepest')) { deepest = own(options, 'deepest'); if (!Number.isSafeInteger(deepest) || deepest < 0 || deepest > LIMITS.deepest) return no('deepest'); }
    if (k.includes('most')) { most = own(options, 'most'); if (!Number.isSafeInteger(most) || most < 0 || most > LIMITS.most) return no('most'); }
  }
  return { ok: true, deepest, most };
}

// every reading of the bytes, and every part that stayed shut
function read(bytes, options) {
  const a = asked(bytes, options);
  if (!a.ok) return a;
  const { readings, shut } = walk(bytes, a.deepest, a.most);
  return { ok: true, readings, shut };
}
// your own finder over every reading: a function that takes a text and gives a list. The same find twice is said once, where it was first seen
function look(bytes, finder, options) {
  const a = asked(bytes, options);
  if (!a.ok) return a;
  if (typeof finder !== 'function') return no('finder');
  const { readings, shut } = walk(bytes, a.deepest, a.most), found = [], had = new Set();
  for (const r of readings) {
    const got = list(finder(r.text), 0, LIMITS.finds);
    if (got === null) return no('finder');
    for (const what of got) { const k = canonical(what); if (k === null || !had.has(k)) { had.add(k); found.push({ by: r.by, what }); } }
  }
  return { ok: true, answer: found.length ? 'found' : shut.length ? 'not all read' : 'nothing found', found, shut, readings: readings.length };
}

const api = { read, look, canonical, LIMITS, WHY, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['unwrap'] = api; }

function cli() {
  const HELP = [
    'unwrap ' + VERSION + ' — every text a file can be read as (MIT, zero dependencies)',
    "  node unwrap.js look FILE 'PATTERN' [--show]   search every reading of FILE for a JavaScript pattern",
    '      one line for each find: how it was wrapped, then its first four letters and its length (--show: all of it)',
    '      exit 0 nothing there, and all of it was read · 1 found · 4 nothing found, but part of it stayed shut',
    '  node unwrap.js read FILE [--text]             one JSON line: each reading, how it was wrapped and how long it is (--text: the text too), and what stayed shut',
    '      exit 0 all of it was read · 4 part of it stayed shut',
    '  exit 3 refused (one JSON line on stderr) · 2 usage · 5 the answer could not be written. FILE may be - for standard input',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2), flag = { look: '--show', read: '--text' }[argv[0]], loud = argv.includes(flag), rest = argv.filter((x) => x !== flag);
  if (argv[0] === '--help' || argv[0] === '-h') { process.exitCode = 0; fullWrite(HELP + '\n', 5, 'unwrap'); return; }
  let pattern = null;
  if (argv[0] === 'look' && rest.length === 3) { try { pattern = new RegExp(rest[2], 'g'); } catch (e) { process.stderr.write('unwrap: ' + e.message + '\n'); process.exitCode = 2; return; } }
  if (!(pattern || (argv[0] === 'read' && rest.length === 2))) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let b;
  try { b = require('fs').readFileSync(rest[1] === '-' ? 0 : rest[1]); } catch (e) { process.stderr.write(JSON.stringify(no('unreadable')) + '\n'); process.exitCode = 3; return; }
  const r = pattern ? look(b, (t) => (t.match(pattern) || []).filter((x) => x.length).slice(0, LIMITS.finds)) : read(b);
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  if (!pattern) {
    process.exitCode = r.shut.length ? 4 : 0;
    fullWrite(canonical({ readings: r.readings.map((x) => (loud ? { by: x.by, letters: x.text.length, text: x.text } : { by: x.by, letters: x.text.length })), shut: r.shut }) + '\n', 5, 'unwrap');
    return;
  }
  const said = (by) => (by.length ? by.join(' > ') : 'as it stands');
  const lines = r.found.map((f) => said(f.by) + ': ' + (loud ? f.what : f.what.slice(0, 4) + '\u2026 (' + f.what.length + ' letters)'));
  lines.push(...r.shut.map((s) => 'shut: ' + (s.by.length ? said(s.by) + ', ' : '') + s.why), r.answer + ' in ' + r.readings + (r.readings === 1 ? ' reading' : ' readings'));
  process.exitCode = { found: 1, 'not all read': 4, 'nothing found': 0 }[r.answer];
  fullWrite(lines.join('\n') + '\n', 5, 'unwrap');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
