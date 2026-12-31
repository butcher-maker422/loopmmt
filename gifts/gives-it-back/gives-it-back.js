#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// gives-it-back — tells a program how much to leave out when it can't keep up, and when to put it all back.
//
//   keepUp({slow, quick, frames, wait, longest}) -> k      k.tell(ms), k.step, k.wait, k.rest(), for a program that's running
//   node gives-it-back.js at CASE.json   CASE {slow: [ms, ...], quick, frames, wait, longest, times: [ms, ...]}
//
// EDGE: gives-it-back goes by how long things took; it does NOT know why they were slow, or whether leaving more out will help.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'gives-it-back goes by how long things took; it does NOT know why they were slow, or whether leaving more out will help.';
const HELP = 'gives-it-back' + ' ' + VERSION + ' — tells a program how much to leave out when it can\'t keep up, and when to put it all back.' + '\n\n' + '  keepUp({slow, quick, frames, wait, longest}) -> k      k.tell(ms), k.step, k.wait, k.rest(), for a program that\'s running~'.replace(/~/g, '\n') + '  node gives-it-back.js at CASE.json\n\nCASE   ' + '{slow: [ms, ...], quick, frames, wait, longest, times: [ms, ...]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

function keepUp(o) {
  const { slow, quick } = o || {}, { frames = 24, wait: first = 4, longest = 64 } = o || {}, stop = (law) => { const e = new Error('gives-it-back: ' + law); e.law = law; throw e; }, time = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0, count = (v) => Number.isInteger(v) && v >= 1;
  if (!Array.isArray(slow) || !slow.length || !slow.every(time)) stop('slow'); if (!time(quick) || slow.some((v) => quick >= v)) stop('quick'); if (!count(frames)) stop('frames'); if (!count(first)) stop('wait'); if (!count(longest) || longest < first) stop('longest');
  let step = 0, seen = [], good = 0, wait = first, tried = null;      // tried: how many looks since a step was last given back, or null when that one's been forgotten
  return {
    tell(ms, most = slow.length) {
      if (!(typeof ms === 'number' && ms >= 0)) stop('times'); seen.push(ms); if (seen.length < frames) return false;
      const mid = seen.sort((a, b) => a - b)[seen.length >> 1], to = Math.min(slow.length, most); seen = [];
      if (tried !== null && ++tried > wait) { wait = Math.max(first, wait / 2); tried = wait > first ? 0 : null; }      // the step it gave back has held, so it's trusted a little more
      if (step < to && mid > slow[step]) { step++; good = 0; if (tried !== null) { wait = Math.min(longest, wait * 2); tried = null; } return true; }
      good = mid < quick ? good + 1 : 0; if (step > 0 && good >= wait) { step--; good = 0; tried = 0; return true; } return false;
    },
    rest() { seen = []; }, get step() { return step; }, get wait() { return wait; },
  };
}
// the same, for times already written down: the step and the wait after each look
function at(c) {
  if (!c || typeof c !== 'object') return no('case'); if (!Array.isArray(c.times) || !c.times.every((v) => typeof v === 'number' && v >= 0)) return no('times'); let k; try { k = keepUp(c); } catch (e) { if (!e.law) throw e; return no(e.law); }
  const frames = c.frames === undefined ? 24 : c.frames, steps = [], waits = []; let changes = 0; c.times.forEach((ms, i) => { if (k.tell(ms)) changes++; if ((i + 1) % frames === 0) { steps.push(k.step); waits.push(k.wait); } });
  return { ok: true, step: k.step, wait: k.wait, changes, steps, waits };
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

const api = { VERSION, EDGE, at, keepUp };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['gives-it-back'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'gives-it-back'); }
})();
