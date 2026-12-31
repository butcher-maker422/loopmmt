#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// where-to-fence — cuts a grid of numbers into rectangles with straight lines, each line put where it best parts one kind of ground from another.
//
//   fence(c) -> the same answer, for a program
//   node where-to-fence.js at CASE.json   CASE {grid: [[number or null, ...], ...], pieces: how many at most, least: the fewest squares a side can be, 1 if left out}
//
// EDGE: where-to-fence makes one cut at a time, the best there is just then; it does NOT look ahead, so four squares colored like a checkerboard look to it like nothing worth cutting.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'where-to-fence makes one cut at a time, the best there is just then; it does NOT look ahead, so four squares colored like a checkerboard look to it like nothing worth cutting.';
const HELP = 'where-to-fence' + ' ' + VERSION + ' — cuts a grid of numbers into rectangles with straight lines, each line put where it best parts one kind of ground from another.' + '\n\n' + '  fence(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node where-to-fence.js at CASE.json\n\nCASE   ' + '{grid: [[number or null, ...], ...], pieces: how many at most, least: the fewest squares a side can be, 1 if left out}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o), known = (v) => v !== null, count = (v) => Number.isInteger(v) && v > 0;
function fence(c) {
  if (!plain(c)) return no('case'); const { grid, pieces } = c, least = c.least === undefined ? 1 : c.least;
  if (!Array.isArray(grid) || !grid.length || !grid.every((L) => Array.isArray(L) && L.length > 0 && L.length === grid[0].length && L.every((v) => v === null || Number.isFinite(v))) || !grid.some((L) => L.some(known))) return no('grid'); if (!count(pieces)) return no('pieces'); if (!count(least)) return no('least');
  // everything's counted from the middling value, so a map of heights near 1,000 loses nothing. And a table of sums from the corner makes any rectangle four look-ups
  const R = grid.length, K = grid[0].length, W = K + 1, all = grid.flat().filter(known), mid = all.reduce((t, v) => t + v / all.length, 0), S = new Float64Array((R + 1) * W), N = new Float64Array((R + 1) * W);
  for (let r = 0; r < R; r++) for (let k = 0; k < K; k++) { const v = grid[r][k], i = (r + 1) * W + k + 1; S[i] = (known(v) ? v - mid : 0) + S[i - 1] + S[i - W] - S[i - W - 1]; N[i] = (known(v) ? 1 : 0) + N[i - 1] + N[i - W] - N[i - W - 1]; }
  const box = (T, a, b, d, e) => T[d * W + e] - T[a * W + e] - T[d * W + b] + T[a * W + b], piece = (r0, c0, r1, c1) => ({ r0, c0, r1, c1, n: box(N, r0, c0, r1, c1), sum: box(S, r0, c0, r1, c1) });
  const took = (a, b) => (a.n > 0 && b.n > 0 ? a.n * b.n / (a.n + b.n) * (a.sum / a.n - b.sum / b.n) ** 2 : 0);      // how much unevenness goes when these two are let be different
  const rough = (p) => { const mean = p.sum / p.n; let t = 0; for (let r = p.r0; r < p.r1; r++) for (let k = p.c0; k < p.c1; k++) if (known(grid[r][k])) t += (grid[r][k] - mid - mean) ** 2; return t; };
  const total = rough(piece(0, 0, R, K)), tiny = total * 1e-12, done = [piece(0, 0, R, K)], cuts = [];
  while (done.length < c.pieces) {
    const best = { got: 0 }, ask = (i, a, b, cut) => { const got = took(a, b); if (got > best.got + tiny) Object.assign(best, { got, i, two: [a, b], cut }); };
    done.forEach((p, i) => { for (let r = p.r0 + least; r <= p.r1 - least; r++) ask(i, piece(p.r0, p.c0, r, p.c1), piece(r, p.c0, p.r1, p.c1), { before: 'row', at: r, from: p.c0, to: p.c1 }); for (let k = p.c0 + least; k <= p.c1 - least; k++) ask(i, piece(p.r0, p.c0, p.r1, k), piece(p.r0, k, p.r1, p.c1), { before: 'column', at: k, from: p.r0, to: p.r1 }); });
    if (!best.two) break; done.splice(best.i, 1, ...best.two); cuts.push({ ...best.cut, took: best.got / total });
  }
  return { ok: true, pieces: done.map((p) => ({ r0: p.r0, c0: p.c0, r1: p.r1, c1: p.c1, mean: mid + p.sum / p.n, spread: Math.sqrt(rough(p) / p.n) })), cuts, left: total > 0 ? done.reduce((t, p) => t + rough(p), 0) / total : 0 };
}
const at = fence;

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

const api = { VERSION, EDGE, at, fence };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['where-to-fence'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'where-to-fence'); }
})();
