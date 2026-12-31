#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// can-you-read-it — every word on a page that's too close in color to what's behind it, as it really looks on the glass.
//
//   node can-you-read-it.js at CASE.json   CASE {"words": [{"ink": color, "behind": [color, ...] from the bottom up, "size": in pixels, "bold": true or false}, ...]}, a color being "#rrggbb" or [red, green, blue, how solid: 0 to 1]
//
// EDGE: can-you-read-it goes by color and size; it does NOT judge a word over a photograph (it counts those and says so), and it can't tell you whether the words are any good.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'can-you-read-it goes by color and size; it does NOT judge a word over a photograph (it counts those and says so), and it can\'t tell you whether the words are any good.';
const HELP = 'can-you-read-it' + ' ' + VERSION + ' — every word on a page that\'s too close in color to what\'s behind it, as it really looks on the glass.' + '\n\n' + ''.replace(/~/g, '\n') + '  node can-you-read-it.js at CASE.json\n\nCASE   ' + '{"words": [{"ink": color, "behind": [color, ...] from the bottom up, "size": in pixels, "bold": true or false}, ...]}, a color being "#rrggbb" or [red, green, blue, how solid: 0 to 1]' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// apart(a, b) -> 1 to 21: how far apart two solid colors are to an eye, WCAG's way. over(coats) -> the one color you see when each is laid on the last, from the bottom up, on white. needs(size, bold) -> 4.5, or 3 for big words
const light = (d) => [0, 1, 2].reduce((s, i) => { const x = d[i] / 255; return s + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); }, 0);
const apart = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }, needs = (size, bold) => (size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5);
const lay = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1), over = (coats, paper) => coats.reduce((under, d) => lay(d, under), paper || [255, 255, 255, 1]), short = (x) => Math.floor(x * 100 + 1e-9) / 100;
// look(from) -> {looked, unsure, poor: [{text, apart, needs, at, many}, ...]}, the hardest to read first. `from` is an element or a document; this one if you don't say
//   looked: how many pieces of text it saw, since nothing wrong with nothing is no news. unsure: how many are over a picture, a film or a canvas, which it can't judge. at: where to find it. many: how many are just like it
//   Left out: what's hidden, what's switched off, and anything you mark data-faint="why"
function look(from) {
  const doc = from ? (from.nodeType === 9 ? from : from.ownerDocument) : document, root = !from || from === doc ? doc.documentElement : from, win = doc.defaultView, dab = doc.createElement('canvas').getContext('2d', { willReadFrequently: true }), css = (e) => win.getComputedStyle(e), seen = new Map(); dab.canvas.width = dab.canvas.height = 1;
  const rgba = (v) => { if (!seen.has(v)) { dab.clearRect(0, 0, 1, 1); dab.fillStyle = '#000'; dab.fillStyle = v; dab.fillRect(0, 0, 1, 1); const d = dab.getImageData(0, 0, 1, 1).data; seen.set(v, [d[0], d[1], d[2], d[3] / 255]); } return seen.get(v).slice(); }, through = (e) => { let o = 1; for (; e && e.nodeType === 1; e = e.parentElement) o *= +css(e).opacity; return o; }, thin = (v, o) => { const d = rgba(v); d[3] *= o; return d; };
  const DRAWN = 'rect,circle,ellipse,path,polygon', name = (q) => q.localName + (q.id ? '#' + q.id : '') + [...q.classList].map((c) => '.' + c).join('');
  // what a shape or a box puts down, or null
  const paint = (e) => { const s = css(e); let d; if (e.ownerSVGElement) { if (!e.matches(DRAWN) || s.fill === 'none' || /^url/.test(s.fill)) return null; d = thin(s.fill, +s.fillOpacity * through(e)); } else d = thin(s.backgroundColor, through(e)); return d[3] > 0.004 && s.visibility !== 'hidden' ? d : null; };
  const behind = (e, x, y) => {
    const svg = e.ownerSVGElement, coats = [], under = []; if (svg) for (const p of svg.querySelectorAll(DRAWN)) (() => { if (!(p.compareDocumentPosition(e) & 4) || p.closest('defs,pattern,clipPath,mask,symbol')) return; const b = p.getBoundingClientRect(), d = b.width && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom && paint(p); if (!d) return; const spot = new win.DOMPoint(x, y).matrixTransform(p.getScreenCTM().inverse()); if (!p.isPointInFill(spot)) return; coats.push(d); })();
    const stack = doc.elementsFromPoint(x, y), own = stack.indexOf(svg || e); let d; if (own >= 0) { for (const q of stack.slice(own)) if (!q.ownerSVGElement && (d = paint(q))) under.unshift(d); } else for (let p = svg || e; p; p = p.parentElement) if ((d = paint(p))) under.unshift(d);      // off the window, or it lets presses through: what it's inside will have to do
    return over(under.concat(coats), css(doc.documentElement).colorScheme.includes('dark') && !css(doc.documentElement).colorScheme.includes('light') ? [0, 0, 0, 1] : undefined);
  };
  const words = [...(root.matches('*') ? [root] : []), ...root.querySelectorAll('*')].filter((e) => {
    if (/^(script|style|title|desc|noscript|template|option|head)$/.test(e.localName) || ![...e.childNodes].some((n) => n.nodeType === 3 && /[^\s\u200b]/.test(n.data))) return false; const s = css(e), b = e.getBoundingClientRect();
    return !(b.width <= 2 || b.height <= 2 || s.visibility !== 'visible' || through(e) === 0 || (s.clipPath !== 'none' && /inset\((50|100)%/.test(s.clipPath)) || e.closest(':disabled,[aria-disabled=true],[data-faint]'));      // two pixels across is there for a screen reader and not for an eye
  });
  const pictured = (e) => { const b = e.getBoundingClientRect(), stack = doc.elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2), i = stack.indexOf(e.ownerSVGElement || e); let d; for (const q of i < 0 ? up(e) : stack.slice(i)) { if (/^(canvas|img|video)$/.test(q.localName) || /url\(/.test(css(q).backgroundImage)) return true; if (!q.ownerSVGElement && (d = paint(q)) && d[3] > 0.9) return false; } return false; }, up = (e) => { const l = []; for (; e; e = e.parentElement) l.push(e); return l; };
  const judge = (e) => {
    const s = css(e), b = e.getBoundingClientRect(), svg = e.ownerSVGElement, o = through(e); let back = behind(e, b.left + b.width / 2, b.top + b.height / 2), k = 1, c;
    if (svg) { const m = e.getScreenCTM(); k = Math.hypot(m.c, m.d) || 1; if (s.stroke !== 'none' && s.paintOrder.startsWith('stroke')) back = lay(thin(s.stroke, +s.strokeOpacity * o), back); c = thin(s.fill, +s.fillOpacity * o); } else c = thin(s.webkitTextFillColor || s.color, o);
    return { text: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), apart: apart(lay(c, back), back), needs: needs(parseFloat(s.fontSize) * k, +s.fontWeight >= 700), at: (e.parentElement ? name(e.parentElement) + ' > ' : '') + name(e) };
  };
  // a word that's off the window is brought onto it, looked at, and everything's put back where it was
  const was = [win.scrollX, win.scrollY], there = (e) => { const b = e.getBoundingClientRect(); if (!doc.elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2).length) e.scrollIntoView({ block: 'center', behavior: 'instant' }); return e; }, by = new Map(); let unsure = 0; const got = [];
  try { for (const e of words) if (pictured(there(e))) unsure++; else got.push(judge(e)); } finally { win.scrollTo({ left: was[0], top: was[1], behavior: 'instant' }); }
  for (const x of got.filter((x) => x.apart < x.needs)) { const k = x.at + '|' + short(x.apart); if (by.has(k)) by.get(k).many++; else by.set(k, Object.assign(x, { apart: short(x.apart), many: 1 })); } return { looked: words.length, unsure, poor: [...by.values()].sort((a, b) => a.apart / a.needs - b.apart / b.needs) };
}
// at(case) -> {ok, says: [{apart, needs, ok}, ...]}
function at(c) {
  if (!c || typeof c !== 'object' || !Array.isArray(c.words)) return no('words'); const color = (v) => { if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1); return Array.isArray(v) && (v.length === 3 || v.length === 4) && v.every((x, i) => typeof x === 'number' && x >= 0 && x <= (i === 3 ? 1 : 255)) ? v.concat(1).slice(0, 4) : null; }, says = [];
  for (const w of c.words) { if (!w || !Array.isArray(w.behind)) return no('word'); const ink = color(w.ink), behind = w.behind.map(color); if (!ink || behind.includes(null)) return no('color'); if (typeof w.size !== 'number' || !(w.size > 0)) return no('size'); const back = over(behind), a = apart(lay(ink, back), back), n = needs(w.size, w.bold === true); says.push({ apart: short(a), needs: n, ok: a >= n }); } return { ok: true, says };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, look, apart, needs, over, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['can-you-read-it'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
