#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* ray-pick.js — which square of ground a dot of the picture is looking at, from an eye anywhere.

   WHY THIS EXISTS. When a picture has one side you can work back from the page to the ground by sums. From anywhere, you follow the look out until it meets something. The usual way asks
   every triangle. On a grid you only ask the squares it passes over, in the order it passes them, so the first one met is the one that's seen.

     ray(view, x, y) -> {from: [x, up, z], way: [x, up, z]}: the look through that dot, `way` one metre long. view: {eye, basis, focal, width, height}, basis being right, up and backward
     grid(ray, {cols, rows, size: 1, high(col, row), most: 1000}) -> {at: [col, row], spot: [x, up, z], far, side} or null
        high -> a level square's height, or its four corners' ([low x low z, high x low z, high x high z, low x high z]), or null for a hole
        side -> 'top', or which way the wall it met faces: 'west' (-x), 'east' (+x), 'north' (-z), 'south' (+z)
     level(ray, up) -> [x, up, z] where it meets a flat level in front of it, or null: what a drag of the ground holds on to
   Library: require('./ray-pick.js')       Browser: window.ForestGifts['ray-pick']       node ray-pick.js --selftest

   EDGE: ray-pick says which square of a grid a look meets; it does NOT hit arbitrary shapes, know what stands on a square, or decide what a press there does. */
(function (root) {
  'use strict';
  function ray(v, x, y) {
    const a = (x - v.width / 2) / v.focal, b = (v.height / 2 - y) / v.focal, d = [0, 1, 2].map((i) => v.basis[0][i] * a + v.basis[1][i] * b - v.basis[2][i]), n = Math.hypot(d[0], d[1], d[2]); return { from: v.eye.slice(), way: d.map((q) => q / n) };
  }
  const level = (r, up) => { if (Math.abs(r.way[1]) < 1e-9) return null; const t = (up - r.from[1]) / r.way[1]; return t > 0 ? [r.from[0] + r.way[0] * t, up, r.from[2] + r.way[2] * t] : null; };
  function grid(r, g) {
    const S = g.size || 1, most = g.most || 1000, W = g.cols * S, D = g.rows * S, [px, py, pz] = r.from, [dx, dy, dz] = r.way; let t0 = 0, t1 = most, came = null;
    // to the edge of the grid first
    for (const [p, d, hi, lo9, hi9] of [[px, dx, W, 'west', 'east'], [pz, dz, D, 'north', 'south']]) {
      if (d === 0) { if (p < 0 || p >= hi) return null; continue; } let a = -p / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a]; if (a > t0) { t0 = a; came = d > 0 ? lo9 : hi9; } t1 = Math.min(t1, b);
    }
    if (!(t1 > t0)) return null;
    const mid = (t) => t + 1e-9, first = (p, d, n) => Math.max(0, Math.min(n - 1, Math.floor((p + d * mid(t0)) / S))); let c = first(px, dx, g.cols), q = first(pz, dz, g.rows);
    const sc = Math.sign(dx), sq = Math.sign(dz), next = (p, d, i, s) => (s === 0 ? Infinity : ((i + (s > 0 ? 1 : 0)) * S - p) / d); let tc = next(px, dx, c, sc), tq = next(pz, dz, q, sq), t = t0;
    for (;;) {
      const out = Math.min(tc, tq, t1), h = g.high(c, q);
      if (h !== null && h !== undefined) {
        // how far the look is over the ground at t: a level square's a straight line, a tilted one's a curve that bends one way, so its ends and its turning place say all there is
        const at = (u) => { const y = py + dy * u; if (!Array.isArray(h)) return y - h; const a = Math.max(0, Math.min(1, (px + dx * u) / S - c)), b = Math.max(0, Math.min(1, (pz + dz * u) / S - q)); return y - ((h[0] * (1 - a) + h[1] * a) * (1 - b) + (h[3] * (1 - a) + h[2] * a) * b); };
        const f0 = at(t); if (f0 <= 0) return met(t, t === t0 && came === null ? 'top' : came);
        const m = (t + out) / 2, fm = at(m), f1 = at(out), bend = 2 * (f0 + f1 - 2 * fm), slope = f1 - f0 - bend, u = bend !== 0 ? -slope / (2 * bend) : -1, low = u > 0 && u < 1 ? t + (out - t) * u : null, end = low !== null && at(low) <= 0 ? low : f1 <= 0 ? out : null;
        if (end !== null) { let a = t, b = end; for (let i = 0; i < 40; i++) { const k = (a + b) / 2; if (at(k) > 0) a = k; else b = k; } return met(b, 'top'); }
      }
      if (out >= t1) return null; t = out;
      if (tc <= tq) { c += sc; came = sc > 0 ? 'west' : 'east'; tc = next(px, dx, c, sc); if (c < 0 || c >= g.cols) return null; } else { q += sq; came = sq > 0 ? 'north' : 'south'; tq = next(pz, dz, q, sq); if (q < 0 || q >= g.rows) return null; }
    }
    function met(u, side) { return { at: [c, q], spot: [px + dx * u, py + dy * u, pz + dz * u], far: u, side }; }
  }
  const api = { ray, grid, level };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['ray-pick'] = api; }
/* >>> gift-block stray-arg · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* stray-arg: the first thing on a command line that nobody asked for, or null when it's all accounted for. alone: the
   options that stand by themselves. withValue: the ones that take the next word. most: how many plain words it can use
   (a file's name, a message). A command that passes over what it doesn't know carries on without it and says all's
   well: a dozen of these Gifts did, handed a file they had no use for (29 December 2026).
   Joins: every-way-in, the Gift that finds this out. */
function strayArg(args, alone, withValue, most) {
  for (var i = 0, words = 0; i < args.length; i++) {
    var a = args[i];
    if (alone.indexOf(a) !== -1) continue;
    if (withValue.indexOf(a) !== -1) { if (++i >= args.length) return a + " with nothing after it"; continue; }
    if (/^--?[A-Za-z]/.test(a) || ++words > most) return a;
  }
  return null;
}
/* <<< gift-block stray-arg <<< */
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) { var stray = strayArg(process.argv.slice(2), ['--help', '-h', '--selftest'], [], 0); if (stray !== null) { process.stderr.write('ray-pick: no use for ' + stray + '. --help says what it takes.\n'); process.exit(2); } const m = grid({ from: [5.5, 10, 5.5], way: [0, -1, 0] }, { cols: 9, rows: 9, high: () => 2 }), ok = m && m.at.join() === '5,5' && m.far === 8 || Math.abs(m.far - 8) < 1e-6; console.log('ray-pick selftest: ' + (ok ? 'ok, straight down is the square below' : 'BROKEN')); process.exit(ok ? 0 : 1); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
