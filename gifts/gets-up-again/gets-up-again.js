#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// gets-up-again — do one thing to a copy of any running world, and hear what held, came back, moved, never settled or went.
//
//   node gets-up-again.js at CASE.json   CASE {"left": [{name: how much}, ...], "hit": [the same], "wide": steps}: two runs you've already got, the one left alone and the one that was hit
//
// EDGE: gets-up-again says what changed next to a twin nobody touched; its words are rules of thumb with their numbers beside them, NOT proof, it does NOT say why, and it can only see as far ahead as you let the two of them run.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v3', EDGE = 'gets-up-again says what changed next to a twin nobody touched; its words are rules of thumb with their numbers beside them, NOT proof, it does NOT say why, and it can only see as far ahead as you let the two of them run.';
const HELP = 'gets-up-again' + ' ' + VERSION + ' — do one thing to a copy of any running world, and hear what held, came back, moved, never settled or went.' + '\n\n' + ''.replace(/~/g, '\n') + '  node gets-up-again.js at CASE.json\n\nCASE   ' + '{"left": [{name: how much}, ...], "hit": [the same], "wide": steps}: two runs you\'ve already got, the one left alone and the one that was hit' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const NONE = 0.001, least = (x) => x.reduce((p, q) => Math.min(p, q)), most = (x) => x.reduce((p, q) => Math.max(p, q));
// each stretch of `wide` steps: what it averages, and how far it swings inside itself
function stretches(v, wide) {
  const avg = [], swing = [], up = [], down = []; let sum = 0;
  v.forEach((x, i) => { sum += x; if (i >= wide) sum -= v[i - wide]; for (const [q, worse] of [[up, (j) => v[j] <= x], [down, (j) => v[j] >= x]]) { while (q.length && worse(q[q.length - 1])) q.pop(); q.push(i); if (q[0] <= i - wide) q.shift(); } if (i >= wide - 1) { avg.push(sum / wide); swing.push(v[up[0]] - v[down[0]]); } });
  return { avg, swing };
}
// look(L, H, wide, longer) -> one row, from stretches of one length. L, H: one thing's numbers, step by step. longer: a second look, which goes by the averages alone, since the first has been over the swings
function look(L, H, wide, longer) {
  const A = stretches(L, wide), B = stretches(H, wide), h = B.avg, inside = B.swing, lo = least(A.avg), hi = most(A.avg), room = Math.max((hi - lo) * 0.25, Math.abs(hi) * 0.05), low = lo - room, high = hi + room;
  const out = h.map((v) => (v >= low && v <= high ? 0 : 1)), far = h.map((v) => v < low - room || v > high + room), n = h.length, half = Math.floor(n / 2), all = stretches(L, L.length).avg[0], some = all > 0 ? stretches(h.slice(half), n - half).avg[0] / all : 1;
  const still = new Array(n + 1).fill(0); for (let i = n - 1; i >= 0; i--) still[i] = still[i + 1] + out[i]; const part = (i) => still[i] / (n - i);
  // an average hides a swing that goes round inside it, so each stretch is asked how far it swings as well
  const usual = longer ? Infinity : most(A.swing) + 2 * room, size = Math.max(1, some), late = h.slice(half), settled = most(late) - least(late) <= size * (high - low) && most(inside.slice(half)) <= size * usual; let from = n; while (from && !far[from - 1] && inside[from - 1] <= usual) from--; while (from < n && (out[from] || part(from) > 0.05)) from++;
  return { word: h[n - 1] <= all * NONE ? 'gone' : !far.includes(true) && part(0) <= 0.02 && most(inside) <= usual ? 'held' : from < n && n - from >= n / 4 ? 'back' : settled ? 'elsewhere' : 'unsettled', from, settled, low, high };
}
// judge(left, hit, wide) -> {name: {word, times, low, high, least, most, lately: [least, most], wide, looks: {stretch: word}, back?}}. left and hit: what was counted, a step at a time, in the one nobody touched and the one somebody did. wide: how many steps make a stretch, since what goes round and round looks level from far enough back
//   low to high is what the untouched one does, stretch by stretch, and `room` over: a quarter of its own swing, or a twentieth of its highest if that's more
//   'held' never left that but for a brush · 'back' left it, came back after `back` steps and stayed the last quarter at least · 'elsewhere' settled somewhere else · 'unsettled' hasn't settled: lately it swings more than the untouched one does, for its size · 'gone' none at the end
//   A short look can't see a loss behind a big swing. So before it says held or back it looks again at stretches twice as long, and twice that, up to a quarter of the watch, and any of them can say no, or that it saw it leave and come back. `looks` has what each one said, and `wide` is the one the word came from. Where they differ, the length you picked was deciding it
//   `times`: how much there was in the second half beside the untouched one's second half; null when that had none. Nothing's held or back whose last quarter is under half of the other's, or over twice
//   These are rules of thumb. A brush is no further out than `room` again, and no more than one stretch in fifty, or one in twenty once it's back. Everything they go by is in the row
function judge(left, hit, wide = 20) {
  const is = {}, n = Math.min(left.length, hit.length), quarter = Math.max(1, Math.floor(n / 4)), W = [wide], fine = (w) => w === 'held' || w === 'back'; while (W[W.length - 1] * 2 < quarter) W.push(W[W.length - 1] * 2); if (W[W.length - 1] < quarter) W.push(quarter);
  for (const k of Object.keys(left[0])) {
    const L = left.map((r) => r[k]), H = hit.map((r) => r[k]), seen = W.map((w, j) => look(L, H, w, j > 0)), end = (v, from) => { let s = 0; for (let i = from; i < n; i++) s += v[i]; return s; }, beside = (from) => (end(L, from) > 0 ? end(H, from) / end(L, from) : null), half = Math.floor(n / 2), q = beside(n - quarter);
    let i = 0; const own = seen[0]; let word = own.word; if (fine(word)) { for (let j = W.length - 1; j > 0; j--) if (!fine(seen[j].word)) { i = j; word = seen[j].word; break; } if (word === 'held') for (let j = W.length - 1; j > 0; j--) if (seen[j].word === 'back') { i = j; word = 'back'; break; } if (fine(word) && q !== null && (q < 0.5 || q > 2)) { i = W.length - 1; word = seen[i].settled ? 'elsewhere' : 'unsettled'; } }
    const late = H.slice(Math.floor(H.length / 2)), row = { word, times: beside(half), low: seen[i].low, high: seen[i].high, least: least(H), most: most(H), lately: [least(late), most(late)], wide: W[i], looks: Object.fromEntries(W.map((w, j) => [w, seen[j].word])) }; if (word === 'back') row.back = seen[i].from; is[k] = row;
  } return is;
}
// trial(world, {seed, before, after, wide, done}) -> the same, for a world you hand over as four calls: open(seed) -> S · copy(S) -> S · step(S) · counts(S) -> {name: how much}
//   before: steps to let it settle first. after: how long to watch. done(S, i): what you do to the copy, before its step i. Do it once with `if (i === 0)`, or go on doing it
//   Whatever the world does by chance has to come from what's in S, so two copies left alone stay the same. If they don't, this throws and doesn't guess
function trial(world, { seed = 1, before = 200, after = 200, wide = 20, done = () => {} } = {}) {
  const S = world.open(seed); for (let i = 0; i < before; i++) world.step(S); const T = world.copy(S), U = world.copy(S), run = (W, hurt) => Array.from({ length: after }, (_, i) => { if (hurt) hurt(W, i); world.step(W); return Object.assign({}, world.counts(W)); });
  const left = run(S), twin = run(U), hit = run(T, done); if (JSON.stringify(left) !== JSON.stringify(twin)) throw new Error('two copies left alone went different ways: its chance has to be in what copy() copies'); return judge(left, hit, wide);
}
// at(case) -> {ok, is: {name: row}}, numbers to six places
function at(c) {
  if (!c || typeof c !== 'object') return no('case'); const row = (r) => !!r && typeof r === 'object' && !Array.isArray(r) && Object.values(r).every((x) => Number.isFinite(x) && x >= 0 && x <= 1e9), runs = (R) => Array.isArray(R) && R.length > 0 && R.length <= 20000 && R.every(row); if (!runs(c.left) || !runs(c.hit)) return no('runs');
  const names = Object.keys(c.left[0]).sort().join('\n'); if (![...c.left, ...c.hit].every((r) => Object.keys(r).sort().join('\n') === names)) return no('names'); if (!Number.isInteger(c.wide) || c.wide < 1 || c.wide > Math.min(c.left.length, c.hit.length)) return no('wide');
  const is = judge(c.left, c.hit, c.wide), six = (x) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 + 0 : Array.isArray(x) ? x.map(six) : x); for (const k of Object.keys(is)) for (const f of Object.keys(is[k])) is[k][f] = six(is[k][f]); return { ok: true, is };
}

/* >>> gift-block full-write · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* full-write: write a whole answer to stdout, all of it or none of it. Node reports a write to a regular file that
   only partly fit (a full disk, a file-size limit, a quota) as a success and drops the count, so into a regular file
   the bytes are counted here, and an answer that did not all fit is taken back out, but only when the file grew by
   exactly what this run wrote: then nothing that was there before and nothing another writer added is removed.
   Into a pipe or a terminal the answer is one write. A reader that has gone away (EPIPE) is not an error. Any other
   failure to write sets process.exitCode to failCode and says so in one line on stderr, prefixed with name.
   Never throws. The shape is cosine-fold's emit() (the cosine-fold Gift, Plumb v2).
   Joins: cosine-fold's emit() (the same logic, left in place: its bytes are the blessed ones). */
function fullWrite(text, failCode, name) {
  var fs = require("fs"), st = null, said = false;
  function failed(e, kept) {
    if (said || (e && e.code === "EPIPE")) return;
    said = true;
    var what = kept === 0 ? ": nothing was kept" : (kept > 0 ? ": a partial file may remain" : "");
    try { process.stderr.write(name + ": cannot write the whole output (" + ((e && e.code) || "error") + ")" + what + "\n"); } catch (x) {}
    process.exitCode = failCode;
  }
  try { st = fs.fstatSync(1); } catch (x) {}
  if (st && st.isFile()) {
    var buf = Buffer.from(String(text), "utf8"), off = 0;
    try {
      while (off < buf.length) {
        var n = fs.writeSync(1, buf, off, buf.length - off);
        if (!(n > 0)) { var short = new Error("short write"); short.code = "EIO"; throw short; }
        off += n;
      }
    } catch (e) {
      var kept = off;
      try { if (off > 0 && fs.fstatSync(1).size === st.size + off) { fs.ftruncateSync(1, st.size); kept = 0; } } catch (x) {}
      failed(e, kept);
    }
    return;
  }
  process.stdout.on("error", function (e) { failed(e); });
  process.stdout.write(String(text), function (e) { if (e) failed(e); });
}
/* <<< gift-block full-write <<< */
function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, judge, trial, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['gets-up-again'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'gets-up-again'); }
})();
