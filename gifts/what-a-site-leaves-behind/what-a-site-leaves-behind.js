#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// what-a-site-leaves-behind — which files a website's pages ask for, which ones nobody asks for, and which are asked for and aren't there.
//
//   node what-a-site-leaves-behind.js at CASE.json   CASE {"files": {name: its words, or null for one that isn't text}, "keep": {name: why} or left out}
//
// EDGE: what-a-site-leaves-behind reads names written out in the files; it does NOT see one your script puts together from pieces, so look before you delete.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'what-a-site-leaves-behind reads names written out in the files; it does NOT see one your script puts together from pieces, so look before you delete.';
const HELP = 'what-a-site-leaves-behind' + ' ' + VERSION + ' — which files a website\'s pages ask for, which ones nobody asks for, and which are asked for and aren\'t there.' + '\n\n  node what-a-site-leaves-behind.js at CASE.json\n\nCASE   ' + '{"files": {name: its words, or null for one that isn\'t text}, "keep": {name: why} or left out}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MOST = 50000000, READ = { html: 1, htm: 1, js: 1, mjs: 1, css: 1, svg: 1, json: 1, webmanifest: 1 }, kindOf = (name) => (/\.([a-z0-9]+)$/i.exec(name) || [, ''])[1].toLowerCase();
// the words of a comment don't count
const bare = (text, kind) => (kind === 'css' ? text.replace(/\/\*[^]*?\*\//g, ' ') : kind === 'js' || kind === 'mjs' ? text.replace(/\/\*[^]*?\*\/|(^|[\s;{}])\/\/[^\n]*/g, ' ') : kind === 'json' || kind === 'webmanifest' ? text : text.replace(/<!--[^]*?-->/g, ' '));
// asks(text, kind) -> {any: [every file name written in it], sure: [the ones in a src, an href or a url()]}. Addresses on other sites aren't names of yours
function asks(text, kind) {
  const words = bare(text, kind), any = new Set(), sure = new Set(), tidy = (name) => name.replace(/^(\.{0,2}\/)+/, '');
  for (const m of words.matchAll(/["'`(=]\s*((?:\.{1,2}\/|\/)*[A-Za-z0-9_@-][A-Za-z0-9_@./-]*\.[a-z0-9]{2,11})(?:[?#][^"'`)\s>]*)?(?=\s*["'`)\s>,])/g)) any.add(tidy(m[1]));
  for (const m of words.matchAll(/(?:\b(?:src|href)\s*=\s*|\burl\(\s*)["']?((?:\.{1,2}\/|\/(?!\/))*[A-Za-z0-9_@-][A-Za-z0-9_@./-]*\.[a-z0-9]{2,11})(?=[?#"')\s>])/g)) sure.add(tidy(m[1]));
  return { any: [...any].sort(), sure: [...sure].sort() };
}
// walk(files) -> {got: Map of file -> who was first to ask, missing: [{name, by}]}, from the pages outward. A name with its folder left off still counts: that can only send too much, never too little
function walk(files) {
  const names = Object.keys(files).sort(), got = new Map(), missing = new Map(), todo = names.filter((n) => /^html?$/.test(kindOf(n))).map((n) => [n, 'a page']);
  const find = (ask) => { const hit = []; for (const name of names) { if (name === ask) hit.push(name); else if (name.endsWith('/' + ask)) hit.push(name); } return hit; }, seen = new Map();
  while (todo.length) {
    const [name, by] = todo.shift(); if (got.has(name)) continue; got.set(name, by); const kind = kindOf(name); if (!READ[kind] || typeof files[name] !== 'string') continue;
    const a = asks(files[name], kind); for (const ask of a.any) { if (!seen.has(ask)) seen.set(ask, find(ask)); for (const hit of seen.get(ask)) if (!got.has(hit)) todo.push([hit, name]); }
    for (const ask of a.sure) if (!(seen.get(ask) || find(ask)).length && !missing.has(ask)) missing.set(ask, name);
  }
  return { got, missing: [...missing].map(([name, by]) => ({ name, by })) };
}
// at(case) -> {ok, goes: [...], left: [nobody asks for these], kept: [nobody does, and you said why], missing: [{name, by}], stale: [you said why it's kept, and a page asks for it now]}
function at(c) {
  const thing = (x) => x !== null && typeof x === 'object' && !Array.isArray(x); if (!thing(c)) return no('case'); if (!thing(c.files) || !Object.values(c.files).every((t) => t === null || typeof t === 'string')) return no('files');
  const keep = c.keep === undefined ? {} : c.keep; if (!thing(keep) || !Object.entries(keep).every(([n, why]) => Object.hasOwn(c.files, n) && typeof why === 'string' && why.trim())) return no('keep'); if (Object.values(c.files).reduce((n, t) => n + (t ? t.length : 0), 0) > MOST) return no('too-long');
  const names = Object.keys(c.files).sort(); if (!names.some((n) => /^html?$/.test(kindOf(n)))) return no('no-page'); const { got, missing } = walk(c.files);
  return { ok: true, goes: names.filter((n) => got.has(n)), left: names.filter((n) => !got.has(n) && !Object.hasOwn(keep, n)), kept: names.filter((n) => Object.hasOwn(keep, n) && !got.has(n)), missing, stale: names.filter((n) => Object.hasOwn(keep, n) && got.has(n)) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, asks, walk, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['what-a-site-leaves-behind'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
