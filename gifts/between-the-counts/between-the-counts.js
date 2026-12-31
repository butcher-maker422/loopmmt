#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// between-the-counts — gives you a number for a year nobody counted, and says whether it was counted, is in between two counts, or is past the end of what anybody knows.
//
//   fill(c) -> the same answer, for a program
//   node between-the-counts.js at CASE.json   CASE {counts: [[when, how many], ...], at: [when, ...], reach: how many, if you want to know when}
//
// EDGE: between-the-counts draws straight lines between the counts you give it; it does NOT know about a boom and a bust that came and went between two of them, and it never guesses past the first or the last.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'between-the-counts draws straight lines between the counts you give it; it does NOT know about a boom and a bust that came and went between two of them, and it never guesses past the first or the last.';
const HELP = 'between-the-counts' + ' ' + VERSION + ' — gives you a number for a year nobody counted, and says whether it was counted, is in between two counts, or is past the end of what anybody knows.' + '\n\n' + '  fill(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node between-the-counts.js at CASE.json\n\nCASE   ' + '{counts: [[when, how many], ...], at: [when, ...], reach: how many, if you want to know when}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o), num = Number.isFinite;
function fill(c) {
  if (!plain(c)) return no('case'); const { counts, reach } = c, asks = c.at === undefined ? [] : c.at; if (!Array.isArray(counts) || !counts.length || !counts.every((p) => Array.isArray(p) && p.length === 2 && p.every(num))) return no('counts');
  const K = counts.slice().sort((p, q) => p[0] - q[0]); if (K.some((p, i) => i > 0 && p[0] === K[i - 1][0])) return no('counts'); if (!Array.isArray(asks) || !asks.every(num)) return no('at'); if (reach !== undefined && !num(reach)) return no('reach');
  const one = (x) => {
    if (x < K[0][0]) return { at: x, much: null, how: 'before', off: K[0][0] - x, from: [K[0][0]] }; const end = K[K.length - 1]; if (x > end[0]) return { at: x, much: null, how: 'after', off: x - end[0], from: [end[0]] };
    const i = K.findIndex((p) => p[0] >= x), b = K[i]; if (b[0] === x) return { at: x, much: b[1], how: 'counted', off: 0, from: [x] }; const a = K[i - 1];
    return { at: x, much: a[1] + (b[1] - a[1]) * ((x - a[0]) / (b[0] - a[0])), how: 'between', off: Math.min(x - a[0], b[0] - x), from: [a[0], b[0]] };
  };
  const out = { ok: true, at: asks.map(one) }; if (reach === undefined) return out;
  // every time the line's at that height: where it goes through, where it only touches, and where it stays a while
  const when = []; K.forEach((b, i) => {
    const a = i > 0 ? K[i - 1] : null, last = when[when.length - 1]; if (a && (a[1] - reach) * (b[1] - reach) < 0) { const x = a[0] + (b[0] - a[0]) * ((reach - a[1]) / (b[1] - a[1])); when.push([x, x]); }
    if (b[1] !== reach) return; if (a && a[1] === reach) { if (last && last[1] === a[0]) last[1] = b[0]; else when.push([a[0], b[0]]); } else when.push([b[0], b[0]]);
  }); out.when = when; return out;
}
const at = fill;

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

const api = { VERSION, EDGE, at, fill };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['between-the-counts'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'between-the-counts'); }
})();
