#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// left-behind — tells you who's left out when a route changes: the stops nothing goes to now, and the trips that used to be one ride and aren't.
//
//   changed(c) -> the same answer, for a program
//   node left-behind.js at CASE.json   CASE {old: [{id, stops: [name, ...]}, ...], now: [{id, stops}, ...]}
//
// EDGE: left-behind knows what stops are on what route; it does NOT know how often it runs, how far the walk is to the next stop, or who was standing there.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'left-behind knows what stops are on what route; it does NOT know how often it runs, how far the walk is to the next stop, or who was standing there.';
const HELP = 'left-behind' + ' ' + VERSION + ' — tells you who\'s left out when a route changes: the stops nothing goes to now, and the trips that used to be one ride and aren\'t.' + '\n\n' + '  changed(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node left-behind.js at CASE.json\n\nCASE   ' + '{old: [{id, stops: [name, ...]}, ...], now: [{id, stops}, ...]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

function changed(c) {
  if (!c || typeof c !== 'object') return no('case'); const { old, now } = c, word = (s) => typeof s === 'string' && s !== '';
  for (const list of [old, now]) { if (!Array.isArray(list) || !list.every((r) => r && typeof r === 'object')) return no('routes'); if (!list.every((r) => word(r.id)) || new Set(list.map((r) => r.id)).size !== list.length) return no('names'); if (!list.every((r) => Array.isArray(r.stops) && r.stops.length > 1 && r.stops.every(word))) return no('stops'); }
  const stops = (list) => [...new Set(list.flatMap((r) => r.stops))], served = new Set(stops(now)), known = new Set(stops(old)), pieces = [], apart = [], seen = new Set();
  // a loop begins wherever you like, so begin it at a stop that's still served
  const turned = (all) => { const ring = all.slice(0, -1), i = ring.findIndex((s) => served.has(s)); return i < 0 ? ring : [...ring.slice(i), ...ring.slice(0, i), ring[i]]; };
  for (const r of old) {
    const loop = r.stops.length > 2 && r.stops[0] === r.stops[r.stops.length - 1]; let run = [], before = null;
    const close = (after) => { pieces.push({ route: r.id, stops: run, between: [before, after], is: before && after ? 'middle' : before || after ? 'end' : 'all' }); run = []; };
    for (const s of loop ? turned(r.stops) : r.stops) { if (!served.has(s)) run.push(s); else { if (run.length) close(s); before = s; } } if (run.length) close(null);
  }
  const on = new Map(); now.forEach((r, k) => { for (const s of new Set(r.stops)) { if (!on.has(s)) on.set(s, []); on.get(s).push(k); } });
  // the fewest rides from one stop to another: everywhere one ride goes, then everywhere two do
  function fewest(from, to) {
    const been = new Set([from]), tried = new Set(); let here = [from];
    for (let rides = 1; here.length; rides++) { const next = []; for (const s of here) on.get(s).forEach((k) => { if (tried.has(k)) return; tried.add(k); for (const x of now[k].stops) if (!been.has(x)) { been.add(x); next.push(x); } }); if (next.includes(to)) return rides; here = next; }
    return null;      // you can't get there
  }
  for (const r of old) { const mine = [...new Set(r.stops)]; mine.forEach((a, i) => mine.slice(i + 1).forEach((b) => {
    if (!served.has(a) || !served.has(b)) return; const key = JSON.stringify(a < b ? [a, b] : [b, a]); if (seen.has(key)) return; seen.add(key); const rides = fewest(a, b); if (rides !== 1) apart.push({ from: a, to: b, was: r.id, rides });
  })); }
  return { ok: true, lost: stops(old).filter((s) => !served.has(s)), added: stops(now).filter((s) => !known.has(s)), pieces, apart };
}
const at = changed;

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

const api = { VERSION, EDGE, at, changed };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['left-behind'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'left-behind'); }
})();
