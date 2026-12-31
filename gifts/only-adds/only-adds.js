#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// only-adds — tells you whether a new version of a list of codes only adds to the old one, so everything saved with the old one still means the same thing.
//
//   compare(c) -> the same answer, for a program
//   node only-adds.js at CASE.json   CASE {older: [thing, ...] or {code: thing, ...}, newer: the same kind, may: [names of fields that can change without harm, ...]}
//
// EDGE: only-adds compares the two lists you give it; it does NOT look at your saves or your code, and it can't know that two things written differently mean the same.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'only-adds compares the two lists you give it; it does NOT look at your saves or your code, and it can\'t know that two things written differently mean the same.';
const HELP = 'only-adds' + ' ' + VERSION + ' — tells you whether a new version of a list of codes only adds to the old one, so everything saved with the old one still means the same thing.' + '\n\n' + '  compare(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node only-adds.js at CASE.json\n\nCASE   ' + '{older: [thing, ...] or {code: thing, ...}, newer: the same kind, may: [names of fields that can change without harm, ...]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), thing = (o) => !!o && typeof o === 'object', plain = (o) => thing(o) && !Array.isArray(o);
function compare(c) {
  if (!plain(c)) return no('case'); const { older, newer } = c, may = c.may === undefined ? [] : c.may; if (!thing(older)) return no('older'); if (!thing(newer) || Array.isArray(older) !== Array.isArray(newer)) return no('newer'); if (!Array.isArray(may) || !may.every((f) => typeof f === 'string')) return no('may');
  // two things are the same when they'd be written the same, whatever order their fields are in. What may change is only looked past at the top
  const spell = (v, top) => (Array.isArray(v) ? '[' + v.map((x) => spell(x)).join() + ']' : plain(v) ? '{' + Object.keys(v).sort().filter((f) => !top || !may.includes(f)).map((f) => JSON.stringify(f) + ':' + spell(v[f])).join() + '}' : JSON.stringify(v)), same = (a, b) => spell(a, true) === spell(b, true);
  const name = (k) => (Array.isArray(older) ? Number(k) : k), gone = [], moved = [], changed = [];
  for (const k of Object.keys(older)) {
    const was = older[k], now = own(newer, k) ? newer[k] : null; if (own(newer, k) && same(was, newer[k])) continue;
    const to = was === null ? [] : Object.keys(newer).filter((j) => same(newer[j], was));      // it's somewhere else now
    if (to.length) moved.push({ at: name(k), was, to: to.map(name), now }); else if (now === null) gone.push({ at: name(k), was }); else changed.push({ at: name(k), was, now });
  }
  return { ok: true, safe: !gone.length && !moved.length && !changed.length, moved, changed, gone, added: Object.keys(newer).filter((k) => !own(older, k)).map(name) };
}
const at = compare;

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

const api = { VERSION, EDGE, at, compare };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['only-adds'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'only-adds'); }
})();
