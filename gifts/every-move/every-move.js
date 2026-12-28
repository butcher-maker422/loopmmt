#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// every-move — two copies of the same history, from two devices, made one with nothing played ever lost.
//
//   node every-move.js at CASE.json   CASE {"a": [play], "b": [play], "idle": [word], "undo": word}, where a play is {"id", "at": number, "acts": [[wait, word], ...]} or {"id", "gone": true}
//
// EDGE: every-move decides which history is whole; it does NOT send, store or date anything, and when a game really went two ways it keeps both and won't pick for you.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'every-move decides which history is whole; it does NOT send, store or date anything, and when a game really went two ways it keeps both and won\'t pick for you.';
const HELP = 'every-move' + ' ' + VERSION + ' — two copies of the same history, from two devices, made one with nothing played ever lost.' + '\n\n  node every-move.js at CASE.json\n\nCASE   ' + '{"a": [play], "b": [play], "idle": [word], "undo": word}, where a play is {"id", "at": number, "acts": [[wait, word], ...]} or {"id", "gone": true}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const copy = (p) => (p.gone ? { id: p.id, gone: true } : { id: p.id, at: p.at, acts: p.acts.map((a) => a.slice()) }), text = (p) => JSON.stringify(p.acts);
const print = (acts) => { let h = 5381; for (const c of JSON.stringify(acts)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
// merge(a, b, {idle: [word]}) -> plays, oldest first. A play is {id, at, acts: [[wait, word], ...]}, or {id, gone: true}. A word in `idle` is written down and isn't playing: put away, came back
function merge(a, b, { idle: quiet = [] } = {}) {
  const idle = (act) => quiet.includes(act[1]), by = new Map(), out = [];
  for (const p of [...a, ...b]) { const id = p.id.split('~')[0]; if (!by.has(id)) by.set(id, []); by.get(id).push(p); }
  // everything played in p is in q too, in the same place
  const inside = (p, q) => { let n = p.acts.length; while (n && idle(p.acts[n - 1])) n--; return n <= q.acts.length && p.acts.slice(0, n).every((x, i) => x[0] === q.acts[i][0] && x[1] === q.acts[i][1]); };
  const order = (p, q) => (text(p) < text(q) ? -1 : text(p) > text(q) ? 1 : p.at - q.at);
  for (const [id, all] of by) {
    if (all.some((p) => p.gone)) { out.push({ id, gone: true }); continue; }
    const ends = all.filter((p, i) => !all.some((q, j) => { if (i === j) return false; if (!inside(p, q)) return false; if (!inside(q, p)) return true; const more = q.acts.length - p.acts.length || order(q, p); return more > 0 || (more === 0 && j < i); }));
    ends.sort(order).forEach((p, i) => out.push(Object.assign(copy(p), { id: i ? id + '~' + print(p.acts) : id })));
  }
  return out.sort((x, y) => (x.at || 0) - (y.at || 0) || (x.id < y.id ? -1 : 1));
}
// stand(acts, {undo, idle}) -> the acts that still count, in order: an undo is written down like anything else, and takes back the last one standing
function stand(acts, { undo = 'undo', idle: quiet = [] } = {}) { const back = []; for (const act of acts) { const what = act[1]; if (what === undo) back.pop(); else if (!quiet.includes(what)) back.push(act); } return back; }
// replay(play, start, step, {upto, undo, idle}) -> how things stand, or stood after `upto` acts. step(state, word, wait) -> the next state
function replay(play, start, step, o = {}) { return stand(play.acts.slice(0, o.upto === undefined ? play.acts.length : o.upto), o).reduce((s, [wait, what]) => step(s, what, wait), start); }
// at(case) -> {ok, plays, stands: [[word]]}
function at(c) {
  const word = (x) => typeof x === 'string' && x.length > 0 && x.length <= 80, few = (x) => Number.isFinite(x) && x >= 0 && x <= 1e15, idle = c && c.idle === undefined ? [] : c && c.idle, undo = c && c.undo === undefined ? 'undo' : c && c.undo;
  if (!c || typeof c !== 'object' || !Array.isArray(c.a) || !Array.isArray(c.b) || !Array.isArray(idle) || !idle.every(word) || !word(undo)) return no('case');
  const sound = (p) => !!p && typeof p === 'object' && word(p.id) && (p.gone === true || (p.gone === undefined && few(p.at) && Array.isArray(p.acts) && p.acts.every((x) => Array.isArray(x) && x.length === 2 && few(x[0]) && word(x[1])))); if (![...c.a, ...c.b].every(sound)) return no('play');
  const plays = merge(c.a, c.b, { idle }); return { ok: true, plays, stands: plays.map((p) => (p.gone ? [] : stand(p.acts, { undo, idle }).map((x) => x[1]))) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, merge, stand, replay, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['every-move'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
