#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// smooth-ride — the line nearest a bumpy one that never bends or climbs faster than you'll allow.
//
//   node smooth-ride.js at CASE.json   CASE {"ground": [height, ...], "bend": the most the climb may change from one step to the next, "climb": the most it may rise or fall in a step}
//
// EDGE: smooth-ride finds the nearest line that keeps to your limits; it does NOT choose the way, hold the ends where they were, know what your ground's made of, or say what's safe for a real road.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v2', EDGE = 'smooth-ride finds the nearest line that keeps to your limits; it does NOT choose the way, hold the ends where they were, know what your ground\'s made of, or say what\'s safe for a real road.';
const HELP = 'smooth-ride' + ' ' + VERSION + ' — the line nearest a bumpy one that never bends or climbs faster than you\'ll allow.' + '\n\n' + ''.replace(/~/g, '\n') + '  node smooth-ride.js at CASE.json\n\nCASE   ' + '{"ground": [height, ...], "bend": the most the climb may change from one step to the next, "climb": the most it may rise or fall in a step}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// five to a row, solved straight through, so a long way's no trouble: a down the middle, b beside it, c beside that
function five(a, b, c, y) {
  const n = y.length, D = new Array(n), p = new Array(n), q = new Array(n), x = new Array(n), m = new Array(n);
  for (let i = 0; i < n; i++) { const P = i > 0 ? p[i - 1] : 0, Q = i > 1 ? q[i - 2] : 0; D[i] = a[i] - (i > 0 ? P * P * D[i - 1] : 0) - (i > 1 ? Q * Q * D[i - 2] : 0); p[i] = (b[i] - (i > 0 ? P * D[i - 1] * q[i - 1] : 0)) / D[i]; q[i] = c[i] / D[i]; m[i] = y[i] - (i > 0 ? P * m[i - 1] : 0) - (i > 1 ? Q * m[i - 2] : 0); }
  for (let i = n - 1; i >= 0; i--) x[i] = m[i] / D[i] - (i + 1 < n ? p[i] * x[i + 1] : 0) - (i + 2 < n ? q[i] * x[i + 2] : 0); return x;
}
// stiff(ground, lam) -> the heights nearest the ground for a rod that stiff: least squares on how far off it is, and `lam` times how much it bends
function stiff(ground, lam) {
  const n = ground.length, a = new Array(n).fill(1), b = new Array(n).fill(0), c = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { a[i - 1] += lam; a[i] += 4 * lam; a[i + 1] += lam; b[i - 1] -= 2 * lam; b[i] -= 2 * lam; c[i - 1] += lam; } return five(a, b, c, ground);
}
const steps = (z) => { const d = new Array(z.length - 1); for (let i = 0; i < d.length; i++) d[i] = z[i + 1] - z[i]; return d; }, big = (v) => { let m = 0; for (const x of v) m = Math.max(m, Math.abs(x)); return m; };
// nearest(ground, bend, climb) -> {line, within}. Every line that keeps to both limits, and the one of them with the least total of squares from the ground
//   A level line keeps to any limits, so there always is one. It starts from the level one, with a wall just inside each limit that gets steeper the nearer it comes, and thins the walls until they hardly count.
//   What makes it a proof and not a good try: with k walls of weight 1/t, the squares left are never more than 2k/t above the least there can be, and two lines that near in squares are that near in height. That's `within`
function nearest(ground, bend, climb) {
  const n = ground.length, mid = ground.reduce((s, v) => s + v / n, 0), g = ground.map((v) => v - mid), span = big(g) || 1, walls = 2 * (n - 2) + (Number.isFinite(climb) ? 2 * (n - 1) : 0), sets = [[1, climb], [2, bend]].filter((s) => Number.isFinite(s[1]) && n > s[0]);
  let z = new Array(n).fill(0), within = Infinity, best = z.slice();
  const slopes = (v) => sets.map(([k]) => (k === 1 ? steps(v) : steps(steps(v)))), cost = (v, t) => { let s = 0; for (let i = 0; i < n; i++) s += t * (v[i] - g[i]) ** 2 / 2; const S = slopes(v); for (let j = 0; j < sets.length; j++) for (const x of S[j]) { const lim = sets[j][1], room = (lim - x) * (lim + x); if (!(room > 0)) return Infinity; s -= Math.log(room); } return s; };
  for (let t = walls / (span * span * n); t < 1e18 / (span * span); t *= 8) {
    let settled = false;
    for (let go = 0; go < 60; go++) {
      const a = new Array(n).fill(t), b = new Array(n).fill(0), c = new Array(n).fill(0), down = new Array(n), S = slopes(z); for (let i = 0; i < n; i++) down[i] = -t * (z[i] - g[i]);
      sets.forEach(([k, lim], j) => S[j].forEach((x, i) => { const u = 1 / (lim - x), v = 1 / (lim + x), pull = u - v, w = u * u + v * v; if (k === 1) { down[i] += pull; down[i + 1] -= pull; a[i] += w; a[i + 1] += w; b[i] -= w; } else { down[i] -= pull; down[i + 1] += 2 * pull; down[i + 2] -= pull; a[i] += w; a[i + 1] += 4 * w; a[i + 2] += w; b[i] -= 2 * w; b[i + 1] -= 2 * w; c[i] += w; } }));
      const d = five(a, b, c, down); let gain = 0; for (let i = 0; i < n; i++) gain += d[i] * down[i]; if (!(gain >= 0)) break; if (gain < 1e-4) { settled = true; break; }
      let far = 1; const now = cost(z, t); let next = z.map((v, i) => v + d[i]); while (far > 1e-12 && !(cost(next, t) <= now - 1e-4 * far * gain)) { far /= 2; next = z.map((v, i) => v + far * d[i]); } if (far <= 1e-12) break; z = next;
    }
    if (!settled) break; best = z.slice(); within = Math.sqrt(2 * (walls * 1.02) / t); if (within < 1e-7 * Math.min(span, bend, climb)) break;
  }
  return { line: best.map((v) => v + mid), within };
}
// ride(ground, {bend, climb}) -> {holds, line, within, cut, fill, steepest, sharpest}. Heights a step apart. bend: the most the climb may change from one step to the next. climb: the most it may rise or fall in one step
//   line: the nearest there is, in squares, to a millionth part or as close as the numbers go. No height in it is further than `within` from the true nearest. holds: it keeps to both, looked at again at the end
function ride(ground, { bend, climb = Infinity }) {
  const told = (line, within) => { let cut = 0, fill = 0; line.forEach((v, i) => { cut = Math.max(cut, ground[i] - v); fill = Math.max(fill, v - ground[i]); }); const d = steps(line), steepest = big(d), sharpest = d.length > 1 ? big(steps(d)) : 0; return { holds: steepest <= climb * (1 + 1e-9) && sharpest <= bend * (1 + 1e-9), line, within, cut, fill, steepest, sharpest }; };
  const asIs = told(ground.slice(), 0); if (asIs.holds) return asIs; const r = nearest(ground, bend, climb); return told(r.line, r.within);
}
// at(case) -> {ok, holds, line, cut, fill, steepest, sharpest}, to four places
function at(c) {
  if (!c || typeof c !== 'object') return no('case'); if (!Array.isArray(c.ground) || c.ground.length < 2 || c.ground.length > 20000 || !c.ground.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e6)) return no('ground');
  if (!(Number.isFinite(c.bend) && c.bend > 0) || !(c.climb === undefined || (Number.isFinite(c.climb) && c.climb > 0))) return no('most'); const four = (x) => Math.round(x * 1e4) / 1e4 + 0, r = ride(c.ground, c);
  return { ok: true, holds: r.holds, line: r.line.map(four), cut: four(r.cut), fill: four(r.fill), steepest: four(r.steepest), sharpest: four(r.sharpest) };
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

const api = { VERSION, EDGE, ride, nearest, stiff, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['smooth-ride'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'smooth-ride'); }
})();
