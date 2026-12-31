#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// missing-from — tells you which place each thing you built was taken from, and how big a hole that left.
//
//   trace(c) -> the same answer, for a program
//   node missing-from.js at CASE.json   CASE {needs: [{id, of, much, at: [x, y]}, ...], sources: [{id, of, has, at: [x, y], dig}, ...], waste, opened, most, far}
//
// EDGE: missing-from sends each thing in turn to whatever's cheapest right then, the way a person would; it does NOT find the plan that's cheapest for everybody.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'missing-from sends each thing in turn to whatever\'s cheapest right then, the way a person would; it does NOT find the plan that\'s cheapest for everybody.';
const HELP = 'missing-from' + ' ' + VERSION + ' — tells you which place each thing you built was taken from, and how big a hole that left.' + '\n\n' + '  trace(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node missing-from.js at CASE.json\n\nCASE   ' + '{needs: [{id, of, much, at: [x, y]}, ...], sources: [{id, of, has, at: [x, y], dig}, ...], waste, opened, most, far}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

function trace(c) {
  if (!c || typeof c !== 'object') return no('case'); const { needs, sources, far } = c, waste = c.waste === undefined ? {} : c.waste, opened = c.opened === undefined ? 1 : c.opened, most = c.most === undefined ? Infinity : c.most;
  const list = (a) => Array.isArray(a) && a.every((v) => v && typeof v === 'object'), word = (s) => typeof s === 'string' && s !== '', size = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0, named = (a) => a.every((v) => word(v.id) && word(v.of)) && new Set(a.map((v) => v.id)).size === a.length;
  if (!list(needs)) return no('needs'); if (!list(sources)) return no('sources'); if (!named(needs) || !named(sources)) return no('names'); if (!needs.every((v) => size(v.much)) || !sources.every((v) => size(v.has) && (v.dig === undefined || size(v.dig)))) return no('sizes');
  if (far !== undefined) { if (!Array.isArray(far) || far.length !== needs.length || !far.every((r) => Array.isArray(r) && r.length === sources.length && r.every((v) => v === null || size(v)))) return no('far'); } else if (![...needs, ...sources].every((v) => Array.isArray(v.at) && v.at.length === 2 && v.at.every(Number.isFinite))) return no('places');
  if (!waste || typeof waste !== 'object' || !Object.values(waste).every((v) => size(v) && v < 1)) return no('waste'); if (!(size(opened) && opened <= 1)) return no('opened'); if (!(most >= 0)) return no('most');
  const S = sources.map((s, n) => ({ id: s.id, of: s.of, at: s.at, dig: s.dig || 0, n, left: s.has, out: 0, waste: 0, for: [] })), took = [], short = []; let hauled = 0;
  needs.forEach((need, i) => {
    const lost = waste[need.of] || 0; let owed = need.much / (1 - lost); const dust = owed * 1e-12;
    while (owed > dust) {
      let best = null; for (const s of S) {
        if (s.of !== need.of || !(s.left > 0)) continue; const way = far ? far[i][s.n] : Math.hypot(s.at[0] - need.at[0], s.at[1] - need.at[1]); if (way === null) continue;      // null: you can't get there from here
        const cost = way + s.dig * (s.out > 0 ? opened : 1); if (cost > most) continue; if (!best || cost < best.cost) best = { s, way, cost };
      }
      if (!best) break; const { s, way, cost } = best, take = Math.min(owed, s.left), good = take * (1 - lost);
      took.push({ need: need.id, from: s.id, out: take, good: take * (1 - lost), cost }); s.left = take === s.left ? 0 : s.left - take; s.out += take; s.waste += take - good; if (!s.for.includes(need.id)) s.for.push(need.id); owed -= take; hauled += good * way;
    }
    if (owed > dust) short.push({ need: need.id, of: need.of, much: owed * (1 - lost) });
  });
  return { ok: true, took, holes: S.filter((s) => s.out > 0).map((s) => ({ id: s.id, of: s.of, out: s.out, left: s.left, waste: s.waste, for: s.for })), short, hauled };
}
const at = trace;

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

const api = { VERSION, EDGE, at, trace };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['missing-from'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'missing-from'); }
})();
