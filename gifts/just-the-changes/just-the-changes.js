#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// just-the-changes — a big picture drawn whole as text every time, and only the parts that came out different put on the page.
//
//   node just-the-changes.js at CASE.json   CASE {"was": the last picture's text, "now": this one's, "key": the attribute that names a group, "data-cell" if you don't say}
//
// EDGE: just-the-changes works on SVG made of groups that each carry a name, side by side; it does NOT draw anything, and if groups come, go or change places it puts the whole picture up again.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'just-the-changes works on SVG made of groups that each carry a name, side by side; it does NOT draw anything, and if groups come, go or change places it puts the whole picture up again.';
const HELP = 'just-the-changes' + ' ' + VERSION + ' — a big picture drawn whole as text every time, and only the parts that came out different put on the page.' + '\n\n' + ''.replace(/~/g, '\n') + '  node just-the-changes.js at CASE.json\n\nCASE   ' + '{"was": the last picture\'s text, "now": this one\'s, "key": the attribute that names a group, "data-cell" if you don\'t say}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const INSIDE = /<g[\s>]/, NS = 'http://www.w3.org/2000/svg';
// split(text, key) -> {tag, head, keys, texts, tail}, or null if it isn't a picture this can take apart: the picture's opening tag, what comes before the groups, each group's name and text, and what comes after
function split(text, key = 'data-cell') {
  const first = '<g ' + key + '="', from = text.indexOf(first), t0 = text.indexOf('<svg'), t1 = text.indexOf('>', t0) + 1; if (from < 0 || t0 < 0 || from < t1) return null; const keys = [], texts = []; let end = from;
  for (let at = from; at >= 0;) { end = text.indexOf('</g>', at) + 4; if (end < 4) return null; const k = at + first.length; keys.push(text.slice(k, text.indexOf('"', k))); texts.push(text.slice(at, end)); if (INSIDE.test(texts[texts.length - 1].slice(2))) return null; at = text.indexOf(first, end); if (at >= 0 && text.slice(end, at).trim()) return null; }
  return { tag: text.slice(t0, t1), head: text.slice(t1, from).trim(), keys, texts, tail: text.slice(end, text.lastIndexOf('</svg>')).trim() };
}
// differ(was, now) -> [i, ...]: which groups read differently, or null when they aren't the same groups in the same order. was, now: from split()
function differ(was, now) { if (!was || !now || was.keys.length !== now.keys.length) return null; const out = []; for (let i = 0; i < now.keys.length; i++) { if (now.keys[i] !== was.keys[i]) return null; if (now.texts[i] !== was.texts[i]) out.push(i); } return out; }
const look = (g) => g.childElementCount + '|' + g.attributes.length + '|' + (g.getAttribute('class') || '') + '|' + (g.getAttribute('style') || '');
// open(box, {key: 'data-cell', most: 0.4, dress(el, name, say)}) -> {show(text, says), of(name)}
//   show(text, says) -> {whole: true} when it put the picture up from nothing, or {whole: false, made: [name, ...]}. `box` holds that picture and nothing else
//     says: {name: a word or two}, if your page does things to a group after it's drawn. dress() is called for each group as it's made, with its word, and a group whose word is new is made again, clean, to be dressed
//     Whatever else gets hung on a group, or on the picture, is gone the next time it's shown, as it would be if you'd drawn it all
//   of(name) -> that group on the page, or null         most: when more than this share of the groups differ, it's quicker to put it all up
function open(box, o) {
  const key = (o && o.key) || 'data-cell', most = o && o.most !== undefined ? o.most : 0.4, dress = (o && o.dress) || null, doc = box.ownerDocument; let kept = null;
  const made = (inside) => { const s = doc.createElementNS(NS, 'svg'); s.innerHTML = inside; return [...s.children]; }, done = (i, says) => { const k = kept.keys[i]; if (dress) dress(kept.nodes[i], k, says[k]); kept.looks[i] = look(kept.nodes[i]); };
  const whole = (text, now, says) => { box.innerHTML = text; kept = null; const svg = box.firstElementChild; if (!now || !svg) return { whole: true }; const all = [...svg.children], a = all.findIndex((x) => x.hasAttribute(key)), b = a + now.keys.length; kept = Object.assign({}, now, { svg, nodes: all.slice(a, b), before: all.slice(0, a), after: all.slice(b), says: Object.assign({}, says), looks: [] }); for (let i = 0; i < now.keys.length; i++) done(i, says); return { whole: true }; };
  function show(text, says = {}) {
    const now = split(text, key), changed = kept && box.firstElementChild === kept.svg ? differ(kept, now) : null; if (!changed) return whole(text, now, says); const due = new Set(changed), n = now.keys.length;
    for (let i = 0; i < n; i++) if (says[now.keys[i]] !== kept.says[now.keys[i]] || kept.nodes[i].parentNode !== kept.svg || look(kept.nodes[i]) !== kept.looks[i]) due.add(i); const redo = [...due].sort((a, b) => a - b); if (redo.length > kept.keys.length * most) return whole(text, now, says);
    const fresh = made(redo.map((i) => now.texts[i]).join('')); if (fresh.length !== redo.length) return whole(text, now, says); for (const x of [...box.childNodes]) if (x !== kept.svg) x.remove();
    const is = {}; for (const m of now.tag.matchAll(/([\w:-]+)="([^"]*)"/g)) is[m[1]] = m[2]; if (now.tag !== kept.tag || kept.svg.attributes.length !== Object.keys(is).length) { for (const x of [...kept.svg.attributes]) if (!(x.name in is)) kept.svg.removeAttribute(x.name); for (const k of Object.keys(is)) if (k !== 'xmlns' && kept.svg.getAttribute(k) !== is[k]) kept.svg.setAttribute(k, is[k]); }
    redo.forEach((i, j) => { const g = kept.nodes[i]; if (g.parentNode === kept.svg) g.replaceWith(fresh[j]); else { let next = i + 1; while (next < n && kept.nodes[next].parentNode !== kept.svg) next++; kept.svg.insertBefore(fresh[j], kept.nodes[next] || kept.after.find((x) => x.parentNode === kept.svg) || null); } kept.nodes[i] = fresh[j]; });
    if (now.head !== kept.head) { for (const x of kept.before) x.remove(); kept.before = made(now.head); kept.nodes[0].before(...kept.before); } if (now.tail !== kept.tail) { for (const x of kept.after) x.remove(); kept.after = made(now.tail); kept.nodes[n - 1].after(...kept.after); }
    const mine = new Set([...kept.before, ...kept.nodes, ...kept.after]); if (kept.svg.childElementCount !== mine.size) for (const x of [...kept.svg.children]) if (!mine.has(x)) x.remove();
    Object.assign(kept, now, { says: Object.assign({}, says) }); for (const i of redo) done(i, says); return { whole: false, made: redo.map((i) => now.keys[i]) };
  }
  return { show, of(name) { const i = kept ? kept.keys.indexOf(name) : -1; return i < 0 ? null : kept.nodes[i]; } };
}
// at(case) -> {ok, whole: true} | {ok, whole: false, made: [name, ...], before, after}: the groups that differ, and whether what's under them or over them does
function at(c) {
  if (!c || typeof c !== 'object' || typeof c.was !== 'string') return no('was'); if (typeof c.now !== 'string') return no('now'); if (c.key !== undefined && !(typeof c.key === 'string' && /^[a-z][\w-]*$/.test(c.key))) return no('key');
  const was = split(c.was, c.key), now = split(c.now, c.key), d = differ(was, now); return d ? { ok: true, whole: false, made: d.map((i) => now.keys[i]), before: was.head !== now.head, after: was.tail !== now.tail } : { ok: true, whole: true };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, open, split, differ, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['just-the-changes'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
