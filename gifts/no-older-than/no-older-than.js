#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// no-older-than — tells you when a thing could have been made, from the years each part of it was around, and which parts must be older or newer than the rest.
//
//   when(c) -> the same answer, for a program
//   node no-older-than.js at CASE.json   CASE {clues: {name: {from: the first year, to: the last}, ...}}  leave out from or to if nobody knows, or if it's still going
//
// EDGE: no-older-than believes the years you give it; it does NOT know when anything was made, and it can't tell an old nail used late from a new nail used at once.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'no-older-than believes the years you give it; it does NOT know when anything was made, and it can\'t tell an old nail used late from a new nail used at once.';
const HELP = 'no-older-than' + ' ' + VERSION + ' — tells you when a thing could have been made, from the years each part of it was around, and which parts must be older or newer than the rest.' + '\n\n' + '  when(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node no-older-than.js at CASE.json\n\nCASE   ' + '{clues: {name: {from: the first year, to: the last}, ...}}  leave out from or to if nobody knows, or if it\'s still going' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
function when(c) {
  if (!plain(c)) return no('case'); const { clues } = c, open = (v) => v === undefined || v === null; if (!plain(clues) || !Object.keys(clues).length) return no('clues'); const all = Object.keys(clues);
  if (!all.every((k) => plain(clues[k]) && Object.keys(clues[k]).every((x) => x === 'from' || x === 'to') && ['from', 'to'].every((x) => open(clues[k][x]) || Number.isFinite(clues[k][x])))) return no('clue');
  const lo = (k) => (open(clues[k].from) ? -Infinity : clues[k].from), hi = (k) => (open(clues[k].to) ? Infinity : clues[k].to), said = (v) => (Number.isFinite(v) ? v : null); if (!all.every((k) => lo(k) <= hi(k))) return no('backwards');
  // walk the years something new turns up. What's around then is a story, unless all of it's still around when the next thing comes: then that one tells it better
  const starts = [...new Set(all.map(lo))].sort((a, b) => (a < b ? -1 : 1)), stories = [];
  starts.forEach((at, i) => {
    const F = all.filter((k) => lo(k) <= at && hi(k) >= at), next = starts[i + 1]; if (!F.length || (next !== undefined && !F.some((k) => hi(k) < next))) return;
    const from = Math.max(...F.map(lo)), to = Math.min(...F.map(hi)), rest = (f, edge) => said(f(...F.filter(edge)));
    const least = (...L) => Math.max(-Infinity, ...L.map(lo)), most = (...L) => Math.min(Infinity, ...L.map(hi));
    stories.push({ from: said(from), to: said(to), fits: F, by: { from: Number.isFinite(from) ? F.filter((k) => lo(k) === from) : [], to: Number.isFinite(to) ? F.filter((k) => hi(k) === to) : [] }, without: { from: rest(least, (k) => lo(k) !== from), to: rest(most, (k) => hi(k) !== to) }, older: all.filter((k) => hi(k) < from), newer: all.filter((k) => lo(k) > to) });
  });
  return { ok: true, agree: stories.length === 1, stories: stories.sort((a, b) => b.fits.length - a.fits.length) };      // they were found the oldest first, and ties stay that way
}
const at = when;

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

const api = { VERSION, EDGE, at, when };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['no-older-than'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'no-older-than'); }
})();
