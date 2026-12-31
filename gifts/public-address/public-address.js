#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// public-address — is this IP address out on the public internet, or inside somebody's house? Ask before your program fetches an address a stranger
// typed. The usual check is three private ranges, and it misses most of the ways in.
//
//   node public-address.js 169.254.169.254 8.8.8.8      one JSON line for each; exit 0 only when every one is public
//
//   isPublic(text) -> true or false. False for anything it can't read: in doubt, no
//   judge(text)    -> { ok, address, family, public, kind, carries }, and never throws. kind says which range; carries is the
//                     IPv4 address inside an IPv6 one, when there is one
//
// Used right it's three steps: look the name up yourself, judge EVERY address that comes back, and connect to the one you judged,
// not to the name again (it can answer differently the second time).
//
// public-address says whether an IP address is out on the public internet; it does NOT look up a name, open a connection, or know what your own network calls private.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'public-address says whether an IP address is out on the public internet; it does NOT look up a name, open a connection, or know what your own network calls private.';
const LIMITS = Object.freeze({ text: 100 });
const KINDS = Object.freeze(['public', 'this-network', 'private', 'shared', 'loopback', 'link-local', 'protocol', 'documentation', 'relay', 'testing', 'multicast', 'reserved', 'unspecified', 'site-local', 'translator']);

// the IANA special-purpose registries, 25 December 2026: the first bytes of a range, how many bits of them count, and what it is
const V4 = [
  [[0], 8, 'this-network'], [[10], 8, 'private'], [[172, 16], 12, 'private'], [[192, 168], 16, 'private'], [[100, 64], 10, 'shared'], [[127], 8, 'loopback'],
  [[169, 254], 16, 'link-local'], [[192, 0, 0], 24, 'protocol'], [[192, 0, 2], 24, 'documentation'], [[198, 51, 100], 24, 'documentation'],
  [[203, 0, 113], 24, 'documentation'], [[192, 88, 99], 24, 'relay'], [[198, 18], 15, 'testing'], [[224], 4, 'multicast'], [[240], 4, 'reserved'],
];
const zeros = (n) => new Array(n).fill(0);
const V6 = [
  [zeros(16), 128, 'unspecified'], [[...zeros(15), 1], 128, 'loopback'], [[0xfc], 7, 'private'], [[0xfe, 0x80], 10, 'link-local'], [[0xfe, 0xc0], 10, 'site-local'],
  [[0xff], 8, 'multicast'], [[0, 0x64, 0xff, 0x9b, 0, 1], 48, 'translator'], [[0x20, 0x01, 0], 23, 'protocol'], [[0x20, 0x01, 0x0d, 0xb8], 32, 'documentation'],
  [[0x3f, 0xff, 0], 20, 'documentation'], [[0x20, 0x02], 16, 'relay'],
];
// an IPv4 address in an IPv6 coat: the last four bytes are the address, and they decide
const COATS = [[[...zeros(10), 0xff, 0xff], 96], [[0, 0x64, 0xff, 0x9b, ...zeros(8)], 96]];
const UNICAST = [[0x20], 3];

const within = (bytes, start, bits) => {
  for (let i = 0; i * 8 < bits; i++) {
    const left = bits - i * 8, mask = left >= 8 ? 255 : (255 << (8 - left)) & 255;
    if ((bytes[i] & mask) !== (start[i] & mask)) return false;
  }
  return true;
};
const kindIn = (bytes, table) => { for (const [start, bits, kind] of table) if (within(bytes, start, bits)) return kind; return null; };

// four numbers, 0 to 255, and no zero in front: 012 is twelve to one program and ten to the next
function four(text) {
  const parts = text.split('.');
  return parts.length === 4 && parts.every((p) => /^(?:0|[1-9][0-9]{0,2})$/.test(p) && Number(p) < 256) ? parts.map(Number) : null;
}
// eight groups of hex, one :: for the zeros between, and the last two may be written as an IPv4
function sixteen(text) {
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const read = (half, last) => {
    if (half === '') return [];
    const out = [], groups = half.split(':');
    for (let i = 0; i < groups.length; i++) {
      if (last && i === groups.length - 1 && groups[i].includes('.')) { const v4 = four(groups[i]); if (!v4) return null; out.push(...v4); continue; }
      if (!/^[0-9a-fA-F]{1,4}$/.test(groups[i])) return null;
      const n = parseInt(groups[i], 16); out.push(n >> 8, n & 255);
    }
    return out;
  };
  const head = read(halves[0], halves.length === 1), tail = halves.length === 2 ? read(halves[1], true) : [];
  if (!head || !tail) return null;
  const gap = 16 - head.length - tail.length;
  if (halves.length === 1 ? gap !== 0 : gap < 2) return null;
  return [...head, ...zeros(gap), ...tail];
}

const no = (law) => ({ ok: false, law, at: null });
function judge(text) {
  if (typeof text !== 'string' || text.length > LIMITS.text) return no('text');
  const v4 = four(text), bytes = v4 || sixteen(text);
  if (!bytes) return no('address');
  let kind, carries = null;
  if (v4) kind = kindIn(v4, V4) || 'public';
  else if (COATS.some(([start, bits]) => within(bytes, start, bits))) { const inner = bytes.slice(12); carries = inner.join('.'); kind = kindIn(inner, V4) || 'public'; }
  else kind = kindIn(bytes, V6) || (within(bytes, UNICAST[0], UNICAST[1]) ? 'public' : 'reserved');
  const hex = (i) => ((bytes[i] << 8) | bytes[i + 1]).toString(16).padStart(4, '0');
  const address = v4 ? text : [0, 2, 4, 6, 8, 10, 12, 14].map(hex).join(':');
  return { ok: true, address, family: v4 ? 4 : 6, public: kind === 'public', kind, carries };
}
const isPublic = (text) => { const r = judge(text); return r.ok && r.public; };

const api = { isPublic, judge, KINDS, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['public-address'] = api; }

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
function cli() {
  const HELP = [
    'public-address ' + VERSION + ' — is this address on the public internet, or inside somebody\'s house (MIT, zero dependencies)',
    '  node public-address.js ADDRESS...     one JSON line for each, in order',
    '  exit 0 every one is public · 3 at least one is not, or is not an address · 2 usage · 5 the answer could not be written',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (argv[0] === '--help' || argv[0] === '-h') { process.exitCode = 0; fullWrite(HELP + '\n', 5, 'public-address'); return; }
  if (!argv.length || argv.some((a) => a.startsWith('-'))) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const all = argv.map(judge);
  process.exitCode = all.every((r) => r.ok && r.public) ? 0 : 3;
  fullWrite(all.map((r) => JSON.stringify(r)).join('\n') + '\n', 5, 'public-address');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
