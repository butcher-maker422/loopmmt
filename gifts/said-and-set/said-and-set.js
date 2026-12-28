#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// said-and-set — whether the things you decided ever got into the settings.
//
//   node said-and-set.js at CASE.json   CASE {"record": {place: its words}, "settings": {...}, "decided": [{"id", "in": place, "says": words, "at": "a.b", "is": value, "each": "a.b" or left out}, ...]}
//
// EDGE: said-and-set reads the decisions you list; it does NOT find ones nobody listed, or know whether a decision was any good.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'said-and-set reads the decisions you list; it does NOT find ones nobody listed, or know whether a decision was any good.';
const HELP = 'said-and-set' + ' ' + VERSION + ' — whether the things you decided ever got into the settings.' + '\n\n  node said-and-set.js at CASE.json\n\nCASE   ' + '{"record": {place: its words}, "settings": {...}, "decided": [{"id", "in": place, "says": words, "at": "a.b", "is": value, "each": "a.b" or left out}, ...]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MOST = 10000, thing = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), text = (x) => typeof x === 'string' && x.trim() !== '';
const plain = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();
const dig = (o, path) => { for (const k of path.split('.')) { if (o === null || typeof o !== 'object' || !Object.hasOwn(o, k)) return undefined; o = o[k]; } return o; };
// two values are the same when they'd be written the same, whatever order their names stand in
const written = (v) => (Array.isArray(v) ? '[' + v.map(written).join() + ']' : thing(v) ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + written(v[k])).join() + '}' : String(JSON.stringify(v))), same = (a, b) => written(a) === written(b);
// judge(decision, record, settings) -> {id, is: 'set' | 'not set' | 'no record', found or wrong}
function judge(d, record, settings) {
  if (!Object.hasOwn(record, d.in) || !plain(record[d.in]).includes(plain(d.says))) return { id: d.id, is: 'no record' };
  const got = dig(settings, d.at);
  if (d.each === undefined) return same(got, d.is) ? { id: d.id, is: 'set' } : { id: d.id, is: 'not set', found: got === undefined ? null : got };
  const rows = got !== null && typeof got === 'object' ? Object.entries(got) : [], wrong = rows.filter(([, row]) => !same(dig(row, d.each), d.is)).map(([name]) => name);
  return rows.length && !wrong.length ? { id: d.id, is: 'set' } : { id: d.id, is: 'not set', wrong };
}
// at(case) -> {ok, answers: one for each decision, owed: how many aren't set}
function at(c) {
  if (!thing(c)) return no('case'); if (!thing(c.record) || !Object.values(c.record).every((t) => typeof t === 'string')) return no('record'); if (c.settings === null || typeof c.settings !== 'object') return no('settings');
  if (!Array.isArray(c.decided)) return no('decided'); if (c.decided.length > MOST) return no('too-many');
  if (!c.decided.every((d) => thing(d) && [d.id, d.in, d.says, d.at].every(text) && d.is !== undefined && (d.each === undefined || text(d.each)))) return no('decided');
  const answers = c.decided.map((d) => judge(d, c.record, c.settings)); return { ok: true, answers, owed: answers.filter((a) => a.is !== 'set').length };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, judge, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['said-and-set'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
