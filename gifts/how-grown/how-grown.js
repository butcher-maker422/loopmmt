#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// how-grown — how big a living thing has got, from what it had to live on each year it was growing.
//
//   node how-grown.js at CASE.json   CASE {"wants": {"light": [[0, 5], [60, 100]]}, "years": [{"n": 3, "had": {"light": 40}}], "window": 6 or left out}
//
// EDGE: how-grown works from the curves you give it; it does NOT know what a bear, a beet or a tree really needs.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v2', EDGE = 'how-grown works from the curves you give it; it does NOT know what a bear, a beet or a tree really needs.';
const HELP = 'how-grown' + ' ' + VERSION + ' — how big a living thing has got, from what it had to live on each year it was growing.' + '\n\n' + ''.replace(/~/g, '\n') + '  node how-grown.js at CASE.json\n\nCASE   ' + '{"wants": {"light": [[0, 5], [60, 100]]}, "years": [{"n": 3, "had": {"light": 40}}], "window": 6 or left out}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MOST = 100000, num = (x) => typeof x === 'number' && Number.isFinite(x);
// height(curve, x) -> the curve's height at x: straight between its points, level past its ends. curve: [[x, percent], ...], x going up
function height(curve, x) {
  if (x <= curve[0][0]) return curve[0][1]; for (let i = 1; i < curve.length; i++) { const [x0, y0] = curve[i - 1], [x1, y1] = curve[i]; if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return curve[curve.length - 1][1];
}
// pace(wants, had) -> {pace, short, unmeasured}: what per cent of a full year a year like that comes to, at most, and the want least met, or null when all were. unmeasured: the wants nobody measured, which are passed over. When that's all of them, pace is null: nobody can say
function pace(wants, had) {
  let least = 100, short = null; const all = Object.keys(wants), unmeasured = all.filter((k) => had[k] === undefined); if (all.length && unmeasured.length === all.length) return { pace: null, short, unmeasured }; for (const k of all) { if (had[k] === undefined) continue; const p = height(wants[k], had[k]); if (p < least) { least = p; short = k; } } return { pace: least, short, unmeasured };
}
// counted(wants, years, window) -> {counts, age, by, unknown, unmeasured}: good years it comes to, how old it is, and the years lost to each want. unknown: years it was growing with nothing measured, which count for nothing either way. unmeasured: for each want, the years that were counted without knowing it, so `counts` is the most it could be
function counted(wants, years, window) {
  let age = 0, counts = 0, unknown = 0; const by = {}, unmeasured = {}; for (const { n, had } of years) { const grows = window === undefined ? n : Math.max(0, Math.min(n, window - age)), p = pace(wants, had); age += n; if (p.pace === null) { unknown += grows; continue; } counts += grows * p.pace / 100; if (p.short !== null) by[p.short] = (by[p.short] || 0) + grows * (100 - p.pace) / 100; for (const k of p.unmeasured) if (grows) unmeasured[k] = (unmeasured[k] || 0) + grows; } return { counts, age, by, unknown, unmeasured };
}
// faults(wants) -> what's wrong with the curves, in words
function faults(wants) {
  const bad = []; for (const [k, c] of Object.entries(wants)) { if (!Array.isArray(c) || !c.length || c.some((q) => !Array.isArray(q) || q.length !== 2 || !q.every(num))) { bad.push(k + ' has no curve'); continue; } c.forEach(([x, y], i) => { if (i && !(x > c[i - 1][0])) bad.push(k + ' goes back on itself'); if (!(y >= 0 && y <= 100)) bad.push(k + ' is off the scale'); }); if (Math.max(...c.map((q) => q[1])) !== 100) bad.push(k + ' is never enough'); } return bad;
}
const plain = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
// at(case) -> {ok, counts, age, by, unknown, unmeasured, paces}
function at(c) {
  if (!plain(c) || !plain(c.wants) || !Array.isArray(c.years)) return no('case'); if (faults(c.wants).length) return no('wants'); if (c.years.length > MOST) return no('too-many');
  if (c.years.some((y) => !plain(y) || !num(y.n) || y.n < 0 || !plain(y.had) || Object.values(y.had).some((v) => !num(v)))) return no('years'); if (c.window !== undefined && !(num(c.window) && c.window >= 0)) return no('window');
  return Object.assign({ ok: true }, counted(c.wants, c.years, c.window), { paces: c.years.map((y) => pace(c.wants, y.had)) });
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

const api = { VERSION, EDGE, height, pace, counted, faults, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['how-grown'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'how-grown'); }
})();
