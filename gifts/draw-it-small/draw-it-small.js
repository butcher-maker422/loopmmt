#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// draw-it-small — a drawing as SVG, with every point that doesn't show left out.
//
//   node draw-it-small.js at CASE.json   CASE {"draw": [{"line": [[x, y], ...]} | {"fill": [ring, ...]} | {"outline": [ring, ...]} | {"disc": [x, y, r]} | {"box": [x, y, w, h]}, each with "ink": "#rrggbb" and maybe "wide", "clear", "dash", "word"], "page": [x, y, w, h], "title", "join", "places"}
//
// EDGE: draw-it-small writes straight lines, flat shapes, circles and boxes; it does NOT draw curves, set type or lay anything out.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'draw-it-small writes straight lines, flat shapes, circles and boxes; it does NOT draw curves, set type or lay anything out.';
const HELP = 'draw-it-small' + ' ' + VERSION + ' — a drawing as SVG, with every point that doesn\'t show left out.' + '\n\n' + ''.replace(/~/g, '\n') + '  node draw-it-small.js at CASE.json\n\nCASE   ' + '{"draw": [{"line": [[x, y], ...]} | {"fill": [ring, ...]} | {"outline": [ring, ...]} | {"disc": [x, y, r]} | {"box": [x, y, w, h]}, each with "ink": "#rrggbb" and maybe "wide", "clear", "dash", "word"], "page": [x, y, w, h], "title", "join", "places"}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const HEX = /^#[0-9a-f]{6}$/i, TAU = 2 * Math.PI, same = (a, b) => a[0] === b[0] && a[1] === b[1], esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// lean(points, slack) -> the ones that show. No point left out was more than `slack` from the line that's left. One pass: from the last point kept, it holds the fan of directions that would pass close enough to everything since, and keeps a point when the next is out of the fan
function lean(pts, slack = 0.0005) {
  if (pts.length < 3) return pts.slice(); const out = [pts[0]]; let last = null, reach, along, lo, hi;
  for (let i = 1; i < pts.length; i++) for (const p = pts[i]; ;) {
    const a = out[out.length - 1], dx = p[0] - a[0], dy = p[1] - a[1], far = Math.hypot(dx, dy), fan = Math.asin(Math.min(1, slack / far));
    if (last === null) { if (far > 0) { last = p; reach = far; along = Math.atan2(dy, dx); hi = fan; lo = -hi; } break; }
    const t = far ? ((((Math.atan2(dy, dx) - along + Math.PI) % TAU) + TAU) % TAU) - Math.PI : Math.PI;
    if (far >= reach && lo <= t && t <= hi) { last = p; reach = far; lo = Math.max(lo, t - fan); hi = Math.min(hi, t + fan); break; } out.push(last); last = null;
  }
  if (last !== null) out.push(last); return out.length > 1 ? out : [pts[0], pts[pts.length - 1]];
}
// a shape's own points, once round. One that begins in the middle of a straight side is begun at its rightmost corner, or that point could never be left out
function ring(c, slack) {
  const r = c.slice(); while (r.length > 1 && same(r[r.length - 1], r[0])) r.pop(); if (r.length < 4) return r;
  let s = 0; if (lean([r[r.length - 1], r[0], r[1]], slack).length < 3) for (let i = 1; i < r.length; i++) if (r[i][0] > r[s][0] || (r[i][0] === r[s][0] && r[i][1] > r[s][1])) s = i;
  const q = r.slice(s).concat(r.slice(0, s)); return lean(q.concat([q[0]]), slack).slice(0, -1);
}
// dashes(points, [on, off, ...]) -> the pieces of the line that are drawn, measured along it
function dashes(pts, pattern) {
  const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const total = at[at.length - 1], out = [], n = pattern.length;
  const spot = (i, s) => { const k = (s - at[i - 1]) / (at[i] - at[i - 1]), a = pts[i - 1], b = pts[i]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  for (let s = 0, d = 0; s < total; d += 2) { const on = pattern[d % n], off = pattern[(d + 1) % n], end = Math.min(total, s + on), piece = []; for (let i = 1; i < pts.length; i++) { const lo = Math.max(s, at[i - 1]), hi = Math.min(end, at[i]); if (lo < hi) { if (!piece.length) piece.push(spot(i, lo)); piece.push(spot(i, hi)); } } if (piece.length) out.push(piece); s += on + off; }
  return out;
}
// pieces(draw, {join, places: 3}) -> {parts: [text, ...], given, kept}: a piece of SVG for each thing drawn, in order. join: lines that follow one another in one ink are one piece, which is a tenth the size when there are thousands
function pieces(draw, o) {
  const places = o && o.places !== undefined ? o.places : 3, slack = 0.5 / 10 ** places, parts = []; let given = 0, kept = 0, run = { key: null };
  const f = (x) => { let s = x.toFixed(places); if (places) s = s.replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; }, path = (p) => { kept += p.length; return 'M' + p.map((q) => f(q[0]) + ' ' + f(q[1])).join(' L'); }, shape = (rings) => rings.filter((c) => c.length).map((c) => { given += c.length; return path(ring(c, slack)) + ' Z'; }).join(' ');
  const clear = (name, a) => (a === undefined || a >= 1 ? '' : ' ' + name + '="' + f(a) + '"'), pen = (x) => ' fill="none" stroke="' + x.ink + '" stroke-width="' + f(x.wide === undefined ? 1 : x.wide) + '" stroke-linecap="round" stroke-linejoin="round"' + clear('stroke-opacity', x.clear), flat = (x) => ' fill="' + x.ink + '"' + clear('fill-opacity', x.clear);
  const word = (x, tag, said) => parts.push('<' + tag + said + (x.word ? ' role="img" aria-label="' + esc(x.word) + '"><title>' + esc(x.word) + '</title></' + tag + '>' : '/>'));
  for (const x of draw) {
    if (x.line) {
      given += x.line.length; const d = (x.dash ? dashes(x.line, x.dash) : [x.line]).map((l) => path(lean(l, slack))).join(' '), ink = pen(x), key = o && o.join && !x.word && (x.clear === undefined || x.clear >= 1) ? ink : null; if (key === null) { run = { key: null }; word(x, 'path', ' d="' + d + '"' + ink); continue; }
      if (key !== run.key) { run = { key, d: [], i: parts.length }; parts.push(''); } run.d.push(d); parts[run.i] = '<path d="' + run.d.join(' ') + '"' + key + '/>'; continue;
    }
    run = { key: null }; if (x.fill) word(x, 'path', ' d="' + shape(x.fill) + '"' + flat(x)); else if (x.outline) word(x, 'path', ' d="' + shape(x.outline) + '"' + pen(x));
    else if (x.disc) word(x, 'circle', ' cx="' + f(x.disc[0]) + '" cy="' + f(x.disc[1]) + '" r="' + f(x.disc[2]) + '"' + flat(x)); else if (x.box) word(x, 'rect', ' x="' + f(x.box[0]) + '" y="' + f(x.box[1]) + '" width="' + f(x.box[2]) + '" height="' + f(x.box[3]) + '"' + flat(x)); else throw new Error('draw-it-small: nothing here to draw: ' + JSON.stringify(x).slice(0, 60));
  }
  return { parts, given, kept };
}
// svg(draw, {page: [x, y, w, h], title, join, places}) -> the whole picture as text, ready to be a file
function svg(draw, o) { return wrap(pieces(draw, o).parts, o); }
const wrap = (parts, o) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + o.page.join(' ') + '"' + (o.title ? ' role="img" aria-label="' + esc(o.title) + '"><title>' + esc(o.title) + '</title>' : '>') + parts.join('') + '</svg>';
// at(case) -> {ok, svg, given, kept}
function at(c) {
  const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e12, spot = (p) => Array.isArray(p) && p.length === 2 && p.every(num), many = (n) => (l) => Array.isArray(l) && l.length >= n && l.every(spot), few = (n) => (l) => Array.isArray(l) && l.length === n && l.every(num), KINDS = { line: many(2), fill: (r) => Array.isArray(r) && r.every(many(1)), outline: (r) => Array.isArray(r) && r.every(many(1)), disc: few(3), box: few(4) };
  if (!c || typeof c !== 'object' || !Array.isArray(c.draw)) return no('draw'); if (!few(4)(c.page) || c.page[2] <= 0 || c.page[3] <= 0) return no('page'); if (c.places !== undefined && !(Number.isInteger(c.places) && c.places >= 0 && c.places <= 8)) return no('places');
  for (const x of c.draw) { const k = Object.keys(KINDS).filter((n) => x && typeof x === 'object' && x[n] !== undefined); if (k.length !== 1 || !KINDS[k[0]](x[k[0]])) return no('thing'); if (!HEX.test(x.ink)) return no('ink'); if ((x.wide !== undefined && !(num(x.wide) && x.wide >= 0)) || (x.clear !== undefined && !(num(x.clear) && x.clear >= 0))) return no('pen'); if (x.dash !== undefined && !(k[0] === 'line' && Array.isArray(x.dash) && x.dash.length && x.dash.length % 2 === 0 && x.dash.every((v) => num(v) && v > 0))) return no('dash'); }
  const got = pieces(c.draw, c); return { ok: true, svg: wrap(got.parts, c), given: got.given, kept: got.kept };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, svg, pieces, lean, dashes, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['draw-it-small'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
