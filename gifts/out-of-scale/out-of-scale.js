#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// out-of-scale — tells you what scale your things are drawn at, and which of them don't fit with the rest.
//
//   check(c) -> the same answer, for a program
//   node out-of-scale.js at CASE.json   CASE {things: [{name, drawn, real}, ...], within, scale}
//
// EDGE: out-of-scale believes the real sizes you give it, and it goes by what most things agree on; it does NOT know if the most are the ones that are wrong.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'out-of-scale believes the real sizes you give it, and it goes by what most things agree on; it does NOT know if the most are the ones that are wrong.';
const HELP = 'out-of-scale' + ' ' + VERSION + ' — tells you what scale your things are drawn at, and which of them don\'t fit with the rest.' + '\n\n' + '  check(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node out-of-scale.js at CASE.json\n\nCASE   ' + '{things: [{name, drawn, real}, ...], within, scale}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const SLACK = 1 + 1e-12;      // 1.2 of something, worked out in a computer, isn't quite 1.2
function check(c) {
  if (!c || typeof c !== 'object') return no('case'); const { things, scale: given } = c, within = c.within === undefined ? 1.25 : c.within, size = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!Array.isArray(things) || !things.length || !things.every((t) => t && typeof t === 'object')) return no('things'); const names = things.map((t) => t.name); if (!names.every((s) => typeof s === 'string' && s) || new Set(names).size !== names.length) return no('names');
  if (!things.every((t) => size(t.drawn) && size(t.real))) return no('sizes'); if (!(size(within) && within >= 1)) return no('within'); if (given !== undefined && !size(given)) return no('scale');
  const rows = things.map(({ name, drawn, real }) => ({ name, real, ratio: real / drawn })).sort((a, b) => a.ratio - b.ratio || (a.name < b.name ? -1 : 1)), n = rows.length;
  let scale = null, agree = 0; const held = new Set();
  if (given !== undefined) scale = given; else {
    // the most things whose sizes are all within reach of each other. Of two groups as big, the one that agrees better
    let won = { many: 0, spread: Infinity, i: 0 }; for (let i = 0; i < n; i++) { let j = i; while (j + 1 < n && rows[j + 1].ratio <= rows[i].ratio * within * SLACK) j++; const many = j - i + 1, spread = rows[j].ratio / rows[i].ratio; if (many > won.many || (many === won.many && spread < won.spread / SLACK)) won = { many, spread, i }; }
    agree = won.many; if (agree * 2 > n) { const { many, i } = won; let mean = 0; for (let k = i; k < i + many; k++) { mean += Math.log(rows[k].ratio); held.add(rows[k].name); } scale = Math.exp(mean / many); }
  }
  const out = rows.map((r) => { const times = scale === null ? null : r.ratio / scale; return { name: r.name, times, should: scale === null ? null : r.real / scale, fits: scale === null ? null : given === undefined ? held.has(r.name) : times <= within * SLACK && times * within * SLACK >= 1 }; });
  if (scale !== null) { const far = (t) => Math.round(Math.abs(Math.log(t.times)) * 1e9); out.sort((a, b) => far(b) - far(a) || (a.name < b.name ? -1 : 1)); if (given !== undefined) agree = out.filter((t) => t.fits).length; }
  return { ok: true, scale, agree, of: n, things: out };
}
const at = check;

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

const api = { VERSION, EDGE, at, check };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['out-of-scale'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'out-of-scale'); }
})();
