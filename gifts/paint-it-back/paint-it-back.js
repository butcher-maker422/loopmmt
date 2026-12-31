#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// paint-it-back — a flat SVG read back into a plain list of what's drawn, and painted on a canvas.
//
//   node paint-it-back.js at CASE.json   CASE {"svg": the picture's text}
//
// EDGE: paint-it-back reads straight lines, flat shapes, circles and boxes in plain colors; it does NOT read curves, type, gradients, stylesheets or anything turned or moved, and says so and stops when it meets one.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'paint-it-back reads straight lines, flat shapes, circles and boxes in plain colors; it does NOT read curves, type, gradients, stylesheets or anything turned or moved, and says so and stops when it meets one.';
const HELP = 'paint-it-back' + ' ' + VERSION + ' — a flat SVG read back into a plain list of what\'s drawn, and painted on a canvas.' + '\n\n' + ''.replace(/~/g, '\n') + '  node paint-it-back.js at CASE.json\n\nCASE   ' + '{"svg": the picture\'s text}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// what's drawn, one plain thing each: {line: [[x, y], ...]} | {fill: [ring, ...]} | {outline: [ring, ...]} | {disc: [x, y, r]} | {box: [x, y, w, h]}, with ink: '#rrggbb', and only where they're not the usual: wide (1), clear (1), word, odd, cap, corner
const KNOWN = new Set(['fill', 'stroke', 'fill-opacity', 'stroke-opacity', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'role', 'id', 'class', 'd', 'points', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2']), SHAPES = new Set(['path', 'polygon', 'polyline', 'line', 'rect', 'circle']);
const TAG = /<!--[^]*?-->|<\?[^]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
const stop = (law, what) => { const e = new Error('paint-it-back: can\'t read ' + String(what).trim().slice(0, 80)); e.law = law; throw e; }, plain = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');
const NUM = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g, numbers = (t) => (String(t).match(NUM) || []).map(Number), pairs = (t) => { const n = numbers(t), out = []; for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]); return out; };
function ink(v) { let hex = String(v).trim().toLowerCase(); if (/^#[0-9a-f]{3}$/.test(hex)) hex = '#' + [1, 2, 3].map((i) => hex[i] + hex[i]).join(''); if (!/^#[0-9a-f]{6}$/.test(hex)) stop('ink', v); return hex; }
// a path's own words -> [{points, shut}], one for each time the pen's put down
function strokes(d) {
  if (/[^MLHVZmlhvz\d\s,.eE+-]/.test(d)) stop('path', d); const out = []; let at = [0, 0], start = [0, 0], run = null; const go = (p) => { if (!run) { run = { points: [at], shut: false }; out.push(run); } at = p; run.points.push(p); };
  for (const [, word, rest] of d.matchAll(/([MLHVZmlhvz])([^MLHVZmlhvz]*)/g)) {
    const near = word === word.toLowerCase(), big = word.toUpperCase(), n = numbers(rest); if (big === 'Z') { if (run) run.shut = true; run = null; at = start.slice(); continue; }
    if (big === 'H' || big === 'V') { for (const v of n) go(big === 'H' ? [near ? at[0] + v : v, at[1]] : [at[0], near ? at[1] + v : v]); continue; } if (!n.length || n.length % 2) stop('path', d);
    for (let i = 0; i < n.length; i += 2) { const p = near ? [at[0] + n[i], at[1] + n[i + 1]] : [n[i], n[i + 1]]; if (big === 'M' && !i) { at = start = p; run = { points: [p], shut: false }; out.push(run); } else go(p); }
  }
  return out;
}
// read(svg) -> {page: [x, y, w, h], title, draw: [thing, ...]}, in the order they're drawn. Something it can't read is thrown, with `law` on it
function read(svg) {
  const out = { page: null, draw: [] }, open = []; let fresh = [], words = null, m; TAG.lastIndex = 0;
  while ((m = TAG.exec(svg))) {
    const [all, end, name, said, one] = m; if (!name) continue;
    if (name === 'title' || name === 'desc') { if (!end && !one) words = TAG.lastIndex; else if (end && name === 'title' && words !== null) { const w = plain(svg.slice(words, m.index)); if (open.length === 1) out.title = w; else for (const x of fresh) x.word = w; } continue; }
    if (end) { open.pop(); continue; } const has = {}; for (const [, k, a, b] of said.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) has[k] = a === undefined ? b : a;
    if (!open.length) { if (name !== 'svg') stop('page', all); const box = numbers(has.viewBox || ''); out.page = box.length === 4 ? box : [0, 0, parseFloat(has.width), parseFloat(has.height)]; if (!out.page.every(Number.isFinite) || out.page[2] <= 0 || out.page[3] <= 0) stop('page', all); if (!one) open.push(name); continue; }
    if (name !== 'g' && !SHAPES.has(name)) stop('thing', all); for (const k of Object.keys(has)) { if (!KNOWN.has(k) && !/^(data|aria)-/.test(k)) stop('thing', name + ' ' + k); if (name === 'g' && /^(fill|stroke)/.test(k)) stop('thing', 'g ' + k); }
    if (!one) open.push(name); if (name === 'g') continue; fresh = things(name, has); for (const x of fresh) out.draw.push(x);
  }
  if (!out.page) stop('page', svg); return out;
}
function things(name, has) {
  const num = (k, d) => (has[k] === undefined ? d : Number(has[k])), out = [], flat = name === 'line' ? 'none' : has.fill === undefined ? '#000000' : has.fill, pen = has.stroke === undefined ? 'none' : has.stroke, with9 = (x, a) => { const c = num(a, 1); if (c < 1) x.clear = c; out.push(x); };
  const runs = name === 'path' ? strokes(has.d || '') : name === 'polygon' ? [{ points: pairs(has.points), shut: true }] : name === 'polyline' ? [{ points: pairs(has.points), shut: false }] : name === 'line' ? [{ points: [[num('x1', 0), num('y1', 0)], [num('x2', 0), num('y2', 0)]], shut: false }] : null;
  const box = [num('x', 0), num('y', 0), num('width', 0), num('height', 0)], disc = [num('cx', 0), num('cy', 0), num('r', 0)];
  if (flat !== 'none') { const x = runs ? { fill: runs.map((r) => r.points) } : name === 'rect' ? { box } : { disc }; x.ink = ink(flat); if (has['fill-rule'] === 'evenodd') x.odd = true; if (!runs || runs.length) with9(x, 'fill-opacity'); }
  if (pen !== 'none') {
    if (name === 'circle') stop('thing', 'circle with a line round it'); const all = runs || [{ points: [[box[0], box[1]], [box[0] + box[2], box[1]], [box[0] + box[2], box[1] + box[3]], [box[0], box[1] + box[3]]], shut: true }], shut = all.filter((r) => r.shut).map((r) => r.points);
    const line = (x) => { x.ink = ink(pen); x.wide = num('stroke-width', 1); if (has['stroke-linecap'] !== 'round') x.cap = has['stroke-linecap'] || 'butt'; if (has['stroke-linejoin'] !== 'round') x.corner = has['stroke-linejoin'] || 'miter'; with9(x, 'stroke-opacity'); };
    if (shut.length) line({ outline: shut }); for (const r of all) if (!r.shut && r.points.length > 1) line({ line: r.points });
  }
  return out;
}
// fit(page, w, h) -> [a, b, c, d, e, f]: the whole page in the middle of a canvas w by h, as big as it'll go. The canvas's own way of saying it
function fit(page, w, h) { const k = Math.min(w / page[2], h / page[3]); return [k, 0, 0, k, (w - page[2] * k) / 2 - page[0] * k, (h - page[3] * k) / 2 - page[1] * k]; }
// paint(ctx, got, {at, snug}) -> how many things. at: where a point of the page goes, six numbers as fit() gives; left out, it's one for one. snug: every shape gets half a dot of its own color round it, so two that touch don't let the paper through. The canvas's own settings are as they were, after
function paint(ctx, got, o) {
  const at = (o && o.at) || [1, 0, 0, 1, 0, 0], hair = 1 / Math.max(1e-6, Math.sqrt(Math.abs(at[0] * at[3] - at[1] * at[2]))), trace = (p) => { ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); };
  ctx.save(); ctx.transform(...at);
  for (const x of got.draw) {
    ctx.globalAlpha = x.clear === undefined ? 1 : x.clear; ctx.fillStyle = ctx.strokeStyle = x.ink; ctx.beginPath(); const rings = x.fill || x.outline; if (rings) for (const r of rings) { trace(r); ctx.closePath(); }
    if (x.line || x.outline) { if (x.line) trace(x.line); ctx.lineWidth = x.wide === undefined ? 1 : x.wide; ctx.lineCap = x.cap || 'round'; ctx.lineJoin = x.corner || 'round'; if (ctx.lineWidth && x.wide !== 0) ctx.stroke(); continue; }
    if (x.disc) ctx.arc(x.disc[0], x.disc[1], x.disc[2], 0, 2 * Math.PI); if (x.box) ctx.rect(...x.box); ctx.fill(x.odd ? 'evenodd' : 'nonzero'); if (o && o.snug && ctx.globalAlpha === 1) { ctx.lineWidth = hair; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  ctx.restore(); return got.draw.length;
}
// at(case) -> {ok, page, title, draw}
function at(c) { if (!c || typeof c.svg !== 'string') return no('svg'); try { return Object.assign({ ok: true }, read(c.svg)); } catch (e) { if (!e.law) throw e; return no(e.law); } }

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, read, paint, fit, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['paint-it-back'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
