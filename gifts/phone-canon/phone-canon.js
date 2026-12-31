#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// phone-canon — one exact form for a phone number. Give it a number as a person typed it, in any of the ways people
// type one ((207) 555-0134, 207 555 0172, +1 (207) 555-0119, 2075550186, 207-555-1234 ext. 12), and it answers the
// number in E.164 (+12075550134), the form to store, match and dial, with an extension carried separately, and a US
// number drawn the way a person writes it: (207) 555-0134. A number it cannot read for certain it refuses, naming why,
// and never rewrites: a seven-digit number has no area code it may guess; a vanity number has letters; twelve digits
// with no + belong to no plan it knows.
//
// Born from a Forest Contacts import where every number came in its source's own shape and the duplicate finder could
// not see that +1 (207) 555-0119 and (207) 555-0119 are one number.
//
//   node phone-canon.js canon "<number>"   one answer, one JSON line; exit 3 when refused
//   node phone-canon.js stream             JSON Lines in (a string, or {"phone": "..."}), one answer per line out
//   node phone-canon.js --help
//
// phone-canon writes a phone number in one exact form (E.164) and shows a US number as (207) 555-0134; it does NOT
// look a number up, check that it rings, guess a missing area code, group a foreign number by its country's plan, or
// rewrite a number it cannot read.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file read or written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.1';
const EDGE = 'phone-canon writes a phone number in one exact form (E.164) and shows a US number as (207) 555-0134; ' +
  'it does NOT look a number up, check that it rings, guess a missing area code, group a foreign number by its ' +
  "country's plan, or rewrite a number it cannot read.";

// ── gift-blocks ──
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
// ── gift-blocks: canonical ──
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
// ── gift-blocks: write ──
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

// ── gift-blocks: the phone-canon core ──
/* >>> gift-block phone-canon · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* phone-canon: one exact form for a phone number. canon(raw) answers {ok, e164, ext, kind, canonical, display} or
   {ok:false, reason}; key(raw) is the matching key (the canonical form without its +, or the raw digits when the
   number cannot be read, so a refused number is never rewritten); display(raw) is how to show it. Pure and total:
   no clock, no network, nothing thrown. Self-contained: it needs no other block, and it hands out one frozen
   PhoneCanon so its names cannot collide with a host file's own. Tenants: the phone-canon gift, the contacts
   engine and the contacts screen, so the stored, matched and shown forms cannot drift apart. v1.1 refuses a
   country code no country holds (unassigned-code); the key reads every rule but that one, so no list change moves
   a key (the gift's Blueprint, S3, S8, D10-D12).
   Joins: phone-groups (the display block beside it; one generator writes its code list) | loopcontact (keys its
   content hash by key()) | the contacts renderer (shows display()). */
const PhoneCanon = (() => {
  const REASONS = Object.freeze(['not-a-string', 'empty', 'letters', 'bad-character', 'plus-misplaced', 'too-short',
    'too-long', 'nanp-invalid', 'ambiguous', 'unassigned-code']);

  // Separators a person or a formatter puts between digits: ASCII space, the Unicode spaces (NBSP U+00A0, the
  // U+2000–U+200B run, U+202F, U+205F, U+3000), hyphen, dot, parentheses, slash.
  const SEPARATORS = /[   -​  　\-.()/]/g;
  // A trailing extension: x, ext, ext., extension, #, or RFC 3966's ;ext= followed by 1 to 6 digits.
  const EXTENSION = /(?:;ext=|\s*(?:extension|ext\.?|x|#)\s*)(\d{1,6})\s*$/i;
  const E164_MIN = 8;
  const E164_MAX = 15;
  // country codes: GENERATED by generate_phone_groups.py codes write; never typed (codes check gates it).
  // libphonenumber resources/PhoneNumberMetadata.xml at commit 7a77e5638a2a, source sha256 f62a559f5364; 215 codes.
  const CODES = new Set((
    '1 7 20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 ' +
    '84 86 90 91 92 93 94 95 98 211 212 213 216 218 220 221 222 223 224 225 226 227 228 229 230 231 232 233 234 ' +
    '235 236 237 238 239 240 241 242 243 244 245 246 247 248 249 250 251 252 253 254 255 256 257 258 260 261 262 ' +
    '263 264 265 266 267 268 269 290 291 297 298 299 350 351 352 353 354 355 356 357 358 359 370 371 372 373 374 ' +
    '375 376 377 378 380 381 382 383 385 386 387 389 420 421 423 500 501 502 503 504 505 506 507 508 509 590 591 ' +
    '592 593 594 595 596 597 598 599 670 672 673 674 675 676 677 678 679 680 681 682 683 685 686 687 688 689 690 ' +
    '691 692 800 808 850 852 853 855 856 870 878 880 881 882 883 886 888 960 961 962 963 964 965 966 967 968 970 ' +
    '971 972 973 974 975 976 977 979 992 993 994 995 996 998').split(' '));
  // country codes end

  function refuse(reason) { return { ok: false, reason }; }

  // NANP: NXX NXX XXXX, N a digit 2 to 9, for both the area code and the exchange.
  function nanpValid(ten) { return ten.length === 10 && ten[0] >= '2' && ten[3] >= '2'; }

  function answer(digits, ext, kind) {
    const e164 = '+' + digits;
    const extPart = ext === null ? '' : ext;
    let display;
    if (kind === 'nanp') {
      const d = digits.slice(1);
      display = '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
    } else {
      display = e164;
    }
    return {
      ok: true, e164, ext, kind,
      canonical: ext === null ? e164 : e164 + ';ext=' + extPart,
      display: ext === null ? display : display + ' ext. ' + extPart,
    };
  }

  // E.164 codes are 1 to 3 digits and prefix-free: a number's code is whichever of its first 1, 2 or 3 digits the
  // list holds.
  function codeHeld(digits) {
    return CODES.has(digits.slice(0, 1)) || CODES.has(digits.slice(0, 2)) || CODES.has(digits.slice(0, 3));
  }

  // read(raw): every rule but the country-code check (the v1 reading). key() reads this, so the code list never moves
  // a key: a stored +999 number keys the same before and after v1.1, with or without its extension (D11).
  function read(raw) {
    if (typeof raw !== 'string') return refuse('not-a-string');
    let s = raw.trim();
    if (s === '') return refuse('empty');
    let ext = null;
    const m = EXTENSION.exec(s);
    if (m && /\d/.test(s.slice(0, m.index))) {
      ext = m[1];
      s = s.slice(0, m.index).trim();
    }
    if (/[A-Za-z]/.test(s)) return refuse('letters');
    const plus = s[0] === '+';
    const body = plus ? s.slice(1) : s;
    if (body.includes('+')) return refuse('plus-misplaced');
    const bare = body.replace(SEPARATORS, '');
    if (!/^\d*$/.test(bare)) return refuse('bad-character');
    const digits = bare;
    if (digits === '') return refuse(plus ? 'too-short' : 'empty');
    if (digits.length > E164_MAX) return refuse('too-long');
    if (plus) {
      if (digits.length < E164_MIN) return refuse('too-short');
      if (digits[0] === '1') {
        return digits.length === 11 && nanpValid(digits.slice(1)) ? answer(digits, ext, 'nanp') : refuse('nanp-invalid');
      }
      return answer(digits, ext, 'intl');
    }
    if (digits.length < 10) return refuse('too-short');
    if (digits.length === 10) return nanpValid(digits) ? answer('1' + digits, ext, 'nanp') : refuse('nanp-invalid');
    if (digits.length === 11 && digits[0] === '1') {
      return nanpValid(digits.slice(1)) ? answer(digits, ext, 'nanp') : refuse('nanp-invalid');
    }
    return refuse('ambiguous');
  }

  // canon(raw) -> {ok:true, e164, ext, kind, canonical, display} | {ok:false, reason}. Pure and total: every value maps
  // to exactly one answer and nothing is thrown. An international number on a code no country holds is refused.
  function canon(raw) {
    const a = read(raw);
    return a.ok && a.kind === 'intl' && !codeHeld(a.e164.slice(1)) ? refuse('unassigned-code') : a;
  }

  // key(raw): the matching key. A readable number keys by its canonical form without the +; a number phone-canon
  // refuses keys by its raw digits (the rule loopcontact used before), so it is never rewritten; a non-string keys ''.
  function key(raw) {
    const a = read(raw);
    if (a.ok) return a.canonical.slice(1);
    return typeof raw === 'string' ? raw.replace(/[^0-9]/g, '') : '';
  }

  // display(raw): how to show it. A readable number shows its display; anything else shows as typed, trimmed.
  function display(raw) {
    const a = canon(raw);
    if (a.ok) return a.display;
    return typeof raw === 'string' ? raw.trim() : '';
  }
  return Object.freeze({ canon, key, display, REASONS });
})();
/* <<< gift-block phone-canon <<< */
const { canon, key, display, REASONS } = PhoneCanon;

const HELP = [
  'phone-canon ' + VERSION + ' — one exact form for a phone number',
  '',
  '  node phone-canon.js canon "<number>"   one answer as one JSON line; exit 0, or 3 when refused',
  '  node phone-canon.js stream             JSON Lines in: a string, or {"phone": "..."}; one answer per line out',
  '  node phone-canon.js --help',
  '',
  'An answer: {"canonical","display","e164","ext","kind":"nanp"|"intl","ok":true}',
  'A refusal: {"ok":false,"reason":R}, R one of: ' + REASONS.join(', '),
  '  (a stream line that is not JSON answers "bad-line")',
  'US numbers: 10 digits, or 11 starting with 1, area code and exchange starting 2-9. Other countries: + then 8-15',
  'digits, shown ungrouped. Extensions: x, ext, ext., extension, # or ;ext= then 1-6 digits.',
  '',
  EDGE,
  '',
].join('\n');

function streamAnswer(line) {
  let v;
  try { v = JSON.parse(line); } catch (e) { return { ok: false, reason: 'bad-line' }; }
  if (isObj(v)) {
    const k = keys(v);
    if (k === null || k.length !== 1 || k[0] !== 'phone') return { ok: false, reason: 'bad-line' };
    v = own(v, 'phone');
  }
  return canon(v === ABSENT ? undefined : v);
}

function main(argv) {
  if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h')) { fullWrite(HELP, 1, 'phone-canon'); return; }
  if (argv.length === 2 && argv[0] === 'canon') {
    const a = canon(argv[1]);
    fullWrite(canonical(a) + '\n', 1, 'phone-canon');
    if (!a.ok) process.exitCode = 3;
    return;
  }
  if (argv.length === 1 && argv[0] === 'stream') {
    const chunks = [];
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => chunks.push(c));
    process.stdin.on('end', () => {
      const out = [];
      for (const line of chunks.join('').split('\n')) {
        if (line.trim() === '') continue;
        out.push(canonical(streamAnswer(line)));
      }
      fullWrite(out.length ? out.join('\n') + '\n' : '', 1, 'phone-canon');
    });
    return;
  }
  process.stderr.write(HELP);
  process.exitCode = 2;
}

const API = Object.freeze({ canon, key, display, canonical, REASONS, VERSION, EDGE });

if (typeof module !== 'undefined' && module && module.exports) {
  module.exports = API;
  if (require.main === module) main(process.argv.slice(2));
} else if (typeof window !== 'undefined') {
  window.ForestGifts = window.ForestGifts || {};
  window.ForestGifts['phone-canon'] = API;
}
})();
