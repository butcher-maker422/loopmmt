#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// over-the-top — tells you how high water stands behind a row of stones, how much goes through each gap, and, the other way round, how much is coming down the brook.
//
//   stand(c) -> the same answer, for a program
//   node over-the-top.js at CASE.json   CASE {row: [{wide, high}, ...] in meters, from one bank to the other, flow: liters a second, or level: how high it's standing, below: how high the water stands on the other side, if it matters}
//
// EDGE: over-the-top is for a brook, a garden or a game, and it's good to maybe one part in ten; it does NOT say whether a dam will hold, and nobody should build one above somebody's house with it.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'over-the-top is for a brook, a garden or a game, and it\'s good to maybe one part in ten; it does NOT say whether a dam will hold, and nobody should build one above somebody\'s house with it.';
const HELP = 'over-the-top' + ' ' + VERSION + ' — tells you how high water stands behind a row of stones, how much goes through each gap, and, the other way round, how much is coming down the brook.' + '\n\n' + '  stand(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node over-the-top.js at CASE.json\n\nCASE   ' + '{row: [{wide, high}, ...] in meters, from one bank to the other, flow: liters a second, or level: how high it\'s standing, below: how high the water stands on the other side, if it matters}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o), num = Number.isFinite, SILL = 1.7;      // meters to the half over seconds: a cubic meter a second gets over a sill 1 wide when it's about 0.7 deep
function stand(c) {
  if (!plain(c)) return no('case'); const { row, below } = c; if (!Array.isArray(row) || !row.length || !row.every((p) => plain(p) && num(p.wide) && p.wide > 0 && num(p.high))) return no('row');
  const flows = c.flow !== undefined, stands = c.level !== undefined; if (flows === stands || (flows ? !(num(c.flow) && c.flow >= 0) : !num(c.level))) return no('ask'); if (below !== undefined && !(num(below) && (flows || below <= c.level))) return no('below');
  const under = below === undefined ? -Infinity : below, lowest = Math.min(...row.map((p) => p.high));
  // what gets over one piece when it stands this high. Once the water on the far side is up over the sill too, it pushes back
  const over = (p, level) => { const h = level - p.high; if (!(h > 0)) return 0; const d = under - p.high; return SILL * p.wide * h ** 1.5 * (d > 0 ? Math.max(0, 1 - (d / h) ** 1.5) ** 0.385 : 1); }, all = (level) => row.reduce((t, p) => t + over(p, level), 0);
  let level = c.level; if (flows) {      // it rises till as much gets over as is coming. More depth always lets more over, so halve the gap till there isn't one
    const want = c.flow / 1000; let a = Math.max(lowest, under), up = 1, b = a + up; while (all(b) < want) b = a + (up *= 2);
    if (want > 0) for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (m === a || m === b) break; if (all(m) < want) a = m; else b = m; } level = want > 0 ? b : a;
  }
  const Q = row.map((p) => over(p, level)), total = Q.reduce((t, q) => t + q, 0); let streams = 0, was = false; for (const q of Q) { const on = q > 0; if (on && !was) streams++; was = on; }
  return { ok: true, level, flow: total * 1000, streams, parts: row.map((p, i) => { const q = Q[i]; return { deep: Math.max(0, level - p.high), flow: q * 1000, share: total > 0 ? q / total : 0 }; }) };
}
const at = stand;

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

const api = { VERSION, EDGE, at, stand };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['over-the-top'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'over-the-top'); }
})();
