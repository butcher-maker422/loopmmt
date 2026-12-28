#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// still-says — whether every quote on a page is still in the place it was quoted from.
//
//   node still-says.js at CASE.json   CASE {"page": "... \"the words\" [name] ...", "sources": {name: its words}}
//
// EDGE: still-says knows the words are still there; it does NOT know whether they mean what the page says they mean.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'still-says knows the words are still there; it does NOT know whether they mean what the page says they mean.';
const HELP = 'still-says' + ' ' + VERSION + ' — whether every quote on a page is still in the place it was quoted from.' + '\n\n  node still-says.js at CASE.json\n\nCASE   ' + '{"page": "... \\"the words\\" [name] ...", "sources": {name: its words}}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MOST = 5000000, letter = /[\p{L}\p{N}]/u;
// words only: a line break, a star or a curly quote isn't a change to what was said
const flat = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\s*\/#>|_`]+/g, ' ').trim().toLowerCase();
const whole = (text, words, i) => !(i > 0 && letter.test(text[i - 1]) && letter.test(words[0])) && !(i + words.length < text.length && letter.test(text[i + words.length]) && letter.test(words[words.length - 1]));
// find(text, words, from) -> where they end, or -1; whole words, so 15 isn't found in 150
function find(text, words, from) { for (let i = text.indexOf(words, from); i >= 0; i = text.indexOf(words, i + 1)) if (whole(text, words, i)) return i + words.length; return -1; }
// quotes(page) -> [{line, quote, from}]: "words" [name], straight or curly quotes. A [link](to somewhere) isn't one
function quotes(page) {
  const out = []; for (const m of page.matchAll(/(?:"([^"]+)"|\u201c([^\u201d]+)\u201d)[.,;]?\s*\[([^\[\]\n]+)\](?!\()/g)) out.push({ line: page.slice(0, m.index).split('\n').length, quote: m[1] || m[2], from: m[3].trim() });
  return out;
}
// stands(quote, source) -> {still, of, words}: is it all there, how many words it has, and how many from its start are still there. Three dots stand for something left out
function stands(quote, source) {
  const text = flat(source), parts = quote.split(/\u2026|\.{3}/).map(flat).filter(Boolean), of = parts.reduce((n, p) => n + p.split(' ').length, 0); let from = 0, words = 0;
  for (const part of parts) {
    const end = find(text, part, from), w = part.split(' ');
    if (end < 0) { let k = 0; while (k < w.length && find(text, w.slice(0, k + 1).join(' '), from) >= 0) k += 1; return { still: false, of, words: words + k }; }
    from = end; words += w.length;
  }
  return { still: of > 0, of, words };
}
// check(page, sources) -> the quotes, each with `is`: 'there', 'gone' or 'no source'
function check(page, sources) { return quotes(page).map((q) => { if (!Object.hasOwn(sources, q.from)) return Object.assign(q, { is: 'no source' }); const s = stands(q.quote, sources[q.from]); return Object.assign(q, { is: s.still ? 'there' : 'gone', words: s.words, of: s.of }); }); }
// at(case) -> {ok, quotes, wrong: how many aren't there}
function at(c) {
  if (c === null || typeof c !== 'object') return no('case'); if (typeof c.page !== 'string') return no('page'); if (c.sources === null || typeof c.sources !== 'object' || Array.isArray(c.sources) || !Object.values(c.sources).every((s) => typeof s === 'string')) return no('sources');
  if (c.page.length + Object.values(c.sources).reduce((n, s) => n + s.length, 0) > MOST) return no('too-long');
  const all = check(c.page, c.sources); return { ok: true, quotes: all, wrong: all.filter((q) => q.is !== 'there').length };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, quotes, stands, check, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['still-says'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
