#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// worn-in — tells you where people will wear a path across a piece of ground, given where they're going.
//
//   walk(c) -> the same answer, for a program
//   node worn-in.js at CASE.json   CASE {wide, tall, trips: [[from, to], ...], cell, high, hard, worn}
//
// EDGE: worn-in sends everybody the quickest way, there and back; it does NOT know about shade, a view, a mean dog, or anybody who'd rather not walk on the grass.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'worn-in sends everybody the quickest way, there and back; it does NOT know about shade, a view, a mean dog, or anybody who\'d rather not walk on the grass.';
const HELP = 'worn-in' + ' ' + VERSION + ' — tells you where people will wear a path across a piece of ground, given where they\'re going.' + '\n\n' + '  walk(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node worn-in.js at CASE.json\n\nCASE   ' + '{wide, tall, trips: [[from, to], ...], cell, high, hard, worn}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// Tobler, "Three presentations on geographical analysis and modeling", 1993: 6 exp(-3.5 |slope + 0.05|) kilometers an hour, and three fifths of that off a path
const STEPS = [[0, 1], [1, 2], [1, 1], [2, 1], [1, 0], [2, -1], [1, -1], [1, -2], [0, -1], [-1, -2], [-1, -1], [-2, -1], [-1, 0], [-2, 1], [-1, 1], [-1, 2]];
function walk(c) {
  if (!c || typeof c !== 'object') return no('case'); const { wide, tall, trips } = c, cell = c.cell === undefined ? 1 : c.cell, worn = c.worn === undefined ? 0.6 : c.worn;
  if (!(Number.isInteger(wide) && Number.isInteger(tall) && wide > 0 && tall > 0)) return no('size'); const n = wide * tall; if (!(Number.isFinite(cell) && cell > 0)) return no('cell'); if (!(Number.isFinite(worn) && worn > 0 && worn <= 1)) return no('worn');
  const high = c.high === undefined ? new Array(n).fill(0) : c.high, hard = c.hard === undefined ? new Array(n).fill(1) : c.hard; if (!Array.isArray(high) || high.length !== n || !high.every(Number.isFinite)) return no('high'); if (!Array.isArray(hard) || hard.length !== n || !hard.every((v) => v === null || (Number.isFinite(v) && v > 0))) return no('hard');
  const square = (k) => Number.isInteger(k) && k >= 0 && k < n; if (!Array.isArray(trips) || !trips.every((t) => Array.isArray(t) && t.length === 2 && t.every(square))) return no('trips');
  const been = new Map(), id = (a, b) => (a < b ? a * n + b : b * n + a);      // each step anybody's taken, and how many of the trips take it
  // every step out of a square: where to, how far, and how many minutes, there and back halved
  function out(a, each) {
    const r = Math.floor(a / wide), q = a % wide;
    STEPS.forEach(([y, x]) => {
      const r2 = r + y, c2 = q + x; if (r2 < 0 || c2 < 0 || r2 >= tall || c2 >= wide) return; const b = r2 * wide + c2, over = [a, b]; if (Math.abs(y) + Math.abs(x) === 3) over.push((r + Math.trunc(y / 2)) * wide + q + Math.trunc(x / 2), (r + Math.sign(y)) * wide + q + Math.sign(x));      // a long step passes between two squares, and they count
      if (over.some((k) => hard[k] === null)) return; const long = cell * Math.hypot(y, x), s = (high[b] - high[a]) / long;
      let time = long * (Math.exp(3.5 * Math.abs(s + 0.05)) + Math.exp(3.5 * Math.abs(s - 0.05))) / 200 * (over.reduce((t, k) => t + hard[k], 0) / over.length); if (!been.has(id(a, b))) time /= worn; each(b, time);
    });
  }
  function one(from, to) {
    if (hard[to] === null) return null;
    const best = new Float64Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), done = new Uint8Array(n), heap = [[0, from]], under = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]); best[from] = 0;
    const push = (v) => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (!under(heap[i], heap[p])) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && under(heap[k + 1], heap[k])) k++; if (!under(heap[k], heap[i])) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top; };
    while (heap.length) { const [, a] = pop(); if (done[a]) continue; done[a] = 1; if (a === to) break; out(a, (b, time) => { const w = best[a] + time; if (w < best[b]) { best[b] = w; came[b] = a; push([w, b]); } }); }
    if (best[to] === Infinity) return null; const cells = []; for (let k = to; k >= 0; k = came[k]) cells.push(k); cells.reverse();
    let metres = 0, fresh = 0; for (let i = 1; i < cells.length; i++) { const a = cells[i - 1], b = cells[i], long = cell * Math.hypot(Math.floor(b / wide) - Math.floor(a / wide), (b % wide) - (a % wide)); metres += long; if (!been.has(id(a, b))) fresh += long; }
    for (let i = 1; i < cells.length; i++) { const a = cells[i - 1], b = cells[i]; been.set(id(a, b), (been.get(id(a, b)) || 0) + 1); }
    return { cells, minutes: best[to], metres, fresh: metres ? fresh / metres : 0 };
  }
  const ways = trips.map(([from, to]) => one(from, to)), paths = [...been].map(([k, many]) => [Math.floor(k / n), k % n, many]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { ok: true, ways, paths };
}
const at = walk;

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

const api = { VERSION, EDGE, at, walk };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['worn-in'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'worn-in'); }
})();
