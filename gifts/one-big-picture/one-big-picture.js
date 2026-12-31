#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// one-big-picture — a huge drawing shown on one canvas, that still knows which part you're pointing at.
//
//   node one-big-picture.js at CASE.json   CASE {"groups": [{"name", "draw": [thing, ...]}, ...] from the bottom up, "asks": [["at", x, y] | ["box", name] | ["seen", [x, y, w, h]], ...]}, a thing being {"fill" | "outline": [ring, ...]} or {"line": [[x, y], ...]} or {"disc": [x, y, r]} or {"box": [x, y, w, h]} with "ink": "#rrggbb"
//
// EDGE: one-big-picture shows flat shapes, lines, circles and boxes; it does NOT read SVG, make the drawing, or tell a screen reader what's in it: that's your page's to do, and it hands you the names to do it with.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'one-big-picture shows flat shapes, lines, circles and boxes; it does NOT read SVG, make the drawing, or tell a screen reader what\'s in it: that\'s your page\'s to do, and it hands you the names to do it with.';
const HELP = 'one-big-picture' + ' ' + VERSION + ' — a huge drawing shown on one canvas, that still knows which part you\'re pointing at.' + '\n\n' + ''.replace(/~/g, '\n') + '  node one-big-picture.js at CASE.json\n\nCASE   ' + '{"groups": [{"name", "draw": [thing, ...]}, ...] from the bottom up, "asks": [["at", x, y] | ["box", name] | ["seen", [x, y, w, h]], ...]}, a thing being {"fill" | "outline": [ring, ...]} or {"line": [[x, y], ...]} or {"disc": [x, y, r]} or {"box": [x, y, w, h]} with "ink": "#rrggbb"' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MARGIN = 0.25, wide = (x) => (x.wide === undefined ? 1 : x.wide), join = (a, b) => { a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]); return a; }, touch = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
// edges(things) -> [left, top, right, bottom] of all of them, with their ink, or null when there's nothing
function edges(draw) {
  let out = null; for (const x of draw) { const w = x.line || x.outline ? wide(x) / 2 : 0, put = (p, r) => { const b = [p[0] - r, p[1] - r, p[0] + r, p[1] + r]; out = out ? join(out, b) : b; }; if (x.line) for (const p of x.line) put(p, w); else if (x.disc) put(x.disc, x.disc[2]); else if (x.box) { put(x.box, 0); put([x.box[0] + x.box[2], x.box[1] + x.box[3]], 0); } else for (const r of x.fill || x.outline) for (const p of r) put(p, w); }
  return out;
}
const near = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy); };
// is this spot on this thing's own ink?
function on(x, px, py) {
  if (x.box) return px >= x.box[0] && px <= x.box[0] + x.box[2] && py >= x.box[1] && py <= x.box[1] + x.box[3]; if (x.disc) return Math.hypot(px - x.disc[0], py - x.disc[1]) <= x.disc[2];
  if (x.line || x.outline) { const w = wide(x) / 2; for (const r of x.line ? [x.line] : x.outline) { const n = r.length; for (let i = x.line ? 1 : 0; i < n; i++) if (near(px, py, r[(i + n - 1) % n], r[i]) <= w) return true; } return false; }
  let turns = 0; for (const r of x.fill) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i]; if ((a[1] > py) !== (b[1] > py) && px < a[0] + ((py - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) turns += b[1] > a[1] ? 1 : -1; } return x.odd ? turns % 2 !== 0 : turns !== 0;
}
function ink(ctx, x) {
  ctx.globalAlpha = x.clear === undefined ? 1 : x.clear; ctx.fillStyle = ctx.strokeStyle = x.ink; ctx.beginPath(); const go = (p) => { if (!p.length) return; ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); };
  if (x.line) go(x.line); else if (x.disc) ctx.arc(x.disc[0], x.disc[1], x.disc[2], 0, 2 * Math.PI); else if (x.box) ctx.rect(...x.box); else for (const r of x.fill || x.outline) { go(r); ctx.closePath(); }
  if (x.line || x.outline) { if (wide(x) > 0) { ctx.lineWidth = wide(x); ctx.lineCap = x.cap || 'round'; ctx.lineJoin = x.corner || 'round'; ctx.stroke(); } } else ctx.fill(x.odd ? 'evenodd' : 'nonzero');
}
// sheet(groups) -> the list behind the picture, with no page in it: at(x, y) -> the name of the group whose ink is there, the top one, or null · box(name) -> [x, y, w, h] or null · seen([x, y, w, h]) -> the names in or touching that part, from the bottom up
//   paint(ctx, at, area, hair) -> how many things: what touches `area` ([left, top, right, bottom]), at the canvas's own six numbers. hair: that much of its own color round every solid shape, so none of the paper shows between two that touch · change(name, draw) -> the area to paint over, or null
function sheet(groups) {
  const list = groups.map((g) => ({ name: g.name, draw: g.draw, edge: edges(g.draw) })), index = new Map(list.map((g, i) => [g.name, i])); if (index.size !== list.length) throw new Error('one-big-picture: two groups have one name');
  return {
    at(x, y) { for (let i = list.length - 1; i >= 0; i--) { const b = list[i].edge; if (!b || x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (list[i].draw.some((t) => on(t, x, y))) return list[i].name; } return null; },
    box(name) { const g = list[index.get(name)], b = g && g.edge; return b ? [b[0], b[1], b[2] - b[0], b[3] - b[1]] : null; }, seen(v) { const area = [v[0], v[1], v[0] + v[2], v[1] + v[3]]; return list.filter((g) => g.edge && touch(g.edge, area)).map((g) => g.name); },
    paint(ctx, at, area, hair) { let n = 0; ctx.save(); ctx.setTransform(...at); for (const g of list) if (g.edge && touch(g.edge, area)) for (const x of g.draw) { ink(ctx, x); n++; if (hair && ctx.globalAlpha === 1 && !x.line && !x.outline) { ctx.lineWidth = hair; ctx.lineJoin = 'round'; ctx.stroke(); } } ctx.restore(); return n; },
    change(name, draw) { const g = list[index.get(name)]; if (!g) throw new Error('one-big-picture: nothing here is called ' + name); const was = g.edge; g.draw = draw; g.edge = edges(draw); const area = g.edge ? g.edge.slice() : was ? was.slice() : null; if (area) if (was) join(area, was); return area; },
  };
}
// open(canvas, groups, {snug}) -> p. The canvas is as big as your page makes it. snug: shut the hairs of paper between shapes that touch, as in a map made of tiles
//   p.look([x, y, w, h], {moving}) -> how many things were painted. That part of the drawing, all of it, in the middle, as big as it'll go. While somebody's dragging say `moving`, and the picture that's there is slid and stretched, which costs nothing; when they stop, look again without it and it's painted sharp
//   p.change(name, draw)     a group's new shapes, or [] for none. Only where it was and where it is gets painted over
//   p.at(x, y), p.box(name), p.seen(view)     as for a sheet          p.spot(event) -> [x, y] in the drawing, for wherever the pointer is
function open(canvas, groups, o) {
  const s = sheet(groups), ctx = canvas.getContext('2d'), back = { pane: canvas.ownerDocument.createElement('canvas'), view: null, k: 1, x: 0, y: 0 }, snug = !!(o && o.snug), win = canvas.ownerDocument.defaultView; let now = null;
  const size = () => { const d = win.devicePixelRatio || 1, w = Math.max(1, Math.round(canvas.clientWidth * d)), h = Math.max(1, Math.round(canvas.clientHeight * d)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } return [w, h]; }, place = (v, w, h) => { const k = Math.min(w / v[2], h / v[3]); return { k, x: (w - v[2] * k) / 2 - v[0] * k, y: (h - v[3] * k) / 2 - v[1] * k }; };
  const show = () => { const r = now.k / back.k; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.setTransform(r, 0, 0, r, now.x - back.x * r, now.y - back.y * r); ctx.drawImage(back.pane, 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0); };
  // part(dots) -> paint those dots of the picture behind, [left, top, right, bottom], and nothing past them
  const part = (d) => { const c = back.pane.getContext('2d'), [l, t, r, b] = d; if (r <= l || b <= t) return 0; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.beginPath(); c.rect(l, t, r - l, b - t); c.clip(); c.clearRect(l, t, r - l, b - t); const e = 1 / back.k, n = s.paint(c, [back.k, 0, 0, back.k, back.x, back.y], [(l - back.x) / back.k - e, (t - back.y) / back.k - e, (r - back.x) / back.k + e, (b - back.y) / back.k + e], snug ? e : 0); c.restore(); return n; };
  return {
    look(view, o9) {
      const [w, h] = size(); now = place(view, w, h); if (o9 && o9.moving && back.view) { show(); return 0; }
      const mx = Math.round(w * MARGIN), my = Math.round(h * MARGIN); back.pane.width = w + 2 * mx; back.pane.height = h + 2 * my; Object.assign(back, { view: view.slice(), k: now.k, x: now.x + mx, y: now.y + my }); const n = part([0, 0, back.pane.width, back.pane.height]); show(); return n;
    },
    change(name, draw) { const a = s.change(name, draw); if (!a || !back.view) return; const f = (v, m, r) => r(v * back.k + m), W = back.pane.width, H = back.pane.height; part([Math.max(0, f(a[0], back.x, Math.floor) - 2), Math.max(0, f(a[1], back.y, Math.floor) - 2), Math.min(W, f(a[2], back.x, Math.ceil) + 2), Math.min(H, f(a[3], back.y, Math.ceil) + 2)]); show(); },
    spot(e) { const b = canvas.getBoundingClientRect(); return now ? [((e.clientX - b.left) * (canvas.width / b.width) - now.x) / now.k, ((e.clientY - b.top) * (canvas.height / b.height) - now.y) / now.k] : null; }, at: s.at, box: s.box, seen: s.seen,
  };
}
// at(case) -> {ok, says: [an answer for each ask]}
function at(c) {
  const num = (x) => typeof x === 'number' && Number.isFinite(x), nums = (n) => (l) => Array.isArray(l) && l.length === n && l.every(num), line = (l) => Array.isArray(l) && l.length > 0 && l.every(nums(2)), rings = (l) => Array.isArray(l) && l.every(line), KIND = { fill: rings, outline: rings, line, disc: nums(3), box: nums(4) };
  if (!c || typeof c !== 'object' || !Array.isArray(c.groups) || !c.groups.every((g) => g && typeof g.name === 'string' && Array.isArray(g.draw))) return no('groups'); if (new Set(c.groups.map((g) => g.name)).size !== c.groups.length) return no('name');
  for (const g of c.groups) for (const x of g.draw) { const k = Object.keys(KIND).filter((n) => x && x[n] !== undefined); if (k.length !== 1 || !KIND[k[0]](x[k[0]]) || !/^#[0-9a-f]{6}$/i.test(x.ink) || (x.wide !== undefined && !(num(x.wide) && x.wide >= 0))) return no('thing'); }
  if (!Array.isArray(c.asks)) return no('asks'); const s = sheet(c.groups), DO = { at: (x, y) => num(x) && num(y) && { a: s.at(x, y) }, box: (n) => typeof n === 'string' && { a: s.box(n) }, seen: (v) => nums(4)(v) && { a: s.seen(v) } }, says = []; for (const ask of c.asks) { const got = Array.isArray(ask) && Object.hasOwn(DO, ask[0]) && DO[ask[0]](...ask.slice(1)); if (!got) return no('asks'); says.push(got.a); } return { ok: true, says };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, open, sheet, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['one-big-picture'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
