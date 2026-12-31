#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// every-move — two copies of the same history, from two devices, made one with nothing played ever lost.
//
//   node every-move.js at CASE.json   CASE {"a": [play], "b": [play], "idle": [word], "undo": word}, where a play is {"id", "at": number, "acts": [[wait, word], ...]} or {"id", "gone": true}. A game that went two ways comes back as two plays with one id, each with a "way"
//
// EDGE: every-move decides which history is whole; it does NOT send, store or date anything, when a game really went two ways it keeps both and won't pick for you, and it can only throw out a whole game, never one way of it.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v2', EDGE = 'every-move decides which history is whole; it does NOT send, store or date anything, when a game really went two ways it keeps both and won\'t pick for you, and it can only throw out a whole game, never one way of it.';
const HELP = 'every-move' + ' ' + VERSION + ' — two copies of the same history, from two devices, made one with nothing played ever lost.' + '\n\n' + ''.replace(/~/g, '\n') + '  node every-move.js at CASE.json\n\nCASE   ' + '{"a": [play], "b": [play], "idle": [word], "undo": word}, where a play is {"id", "at": number, "acts": [[wait, word], ...]} or {"id", "gone": true}. A game that went two ways comes back as two plays with one id, each with a "way"' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const copy = (p) => ({ id: p.id, at: p.at, acts: p.acts.map((a) => a.slice()) }), text = (p) => JSON.stringify(p.acts);
const print = (acts) => { let h = 5381; for (const c of JSON.stringify(acts)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
// merge(a, b, {idle: [word]}) -> plays, oldest first. A play is {id, at, acts: [[wait, word], ...]}, or {id, gone: true}. A word in `idle` is written down and isn't playing: put away, came back
//   An id is yours and is never read into: any word will do. Where one game went two ways, both have its id, and each has a `way` to tell it by. `gone` throws out the whole game, every way of it, so one way can't be thrown out alone
function merge(a, b, { idle: quiet = [] } = {}) {
  const idle = (act) => quiet.includes(act[1]), by = new Map(), out = [];
  for (const p of [...a, ...b]) { if (p.gone && p.way !== undefined) throw new Error('one way of a game can’t be thrown out alone: gone is for the whole of ' + p.id); if (!by.has(p.id)) by.set(p.id, []); by.get(p.id).push(p); }
  // everything played in p is in q too, in the same place
  const inside = (p, q) => { let n = p.acts.length; while (n && idle(p.acts[n - 1])) n--; return n <= q.acts.length && p.acts.slice(0, n).every((x, i) => x[0] === q.acts[i][0] && x[1] === q.acts[i][1]); };
  const order = (p, q) => (text(p) < text(q) ? -1 : text(p) > text(q) ? 1 : p.at - q.at);
  for (const [id, all] of by) {
    if (all.some((p) => p.gone)) { out.push({ id, gone: true }); continue; }
    const ends = all.filter((p, i) => !all.some((q, j) => { if (i === j) return false; if (!inside(p, q)) return false; if (!inside(q, p)) return true; const more = q.acts.length - p.acts.length || order(q, p); return more > 0 || (more === 0 && j < i); }));
    ends.sort(order); const ways = []; for (const p of ends) { let way = print(p.acts); while (ways.includes(way)) way += '-'; ways.push(way); out.push(ends.length > 1 ? Object.assign(copy(p), { way }) : copy(p)); }
  }
  return out.sort((x, y) => (x.at || 0) - (y.at || 0) || (x.id < y.id ? -1 : x.id > y.id ? 1 : order(x, y)));
}
// stand(acts, {undo, idle}) -> the acts that still count, in order: an undo is written down like anything else, and takes back the last one standing
function stand(acts, { undo = 'undo', idle: quiet = [] } = {}) { const back = []; for (const act of acts) { const what = act[1]; if (what === undo) back.pop(); else if (!quiet.includes(what)) back.push(act); } return back; }
// replay(play, start, step, {upto, undo, idle}) -> how things stand, or stood after `upto` acts. step(state, word, wait) -> the next state
function replay(play, start, step, o = {}) { return stand(play.acts.slice(0, o.upto === undefined ? play.acts.length : o.upto), o).reduce((s, [wait, what]) => step(s, what, wait), start); }
// at(case) -> {ok, plays, stands: [[word]]}
function at(c) {
  const word = (x) => typeof x === 'string' && x.length > 0 && x.length <= 80, few = (x) => Number.isFinite(x) && x >= 0 && x <= 1e15, idle = c && c.idle === undefined ? [] : c && c.idle, undo = c && c.undo === undefined ? 'undo' : c && c.undo;
  if (!c || typeof c !== 'object' || !Array.isArray(c.a) || !Array.isArray(c.b) || !Array.isArray(idle) || !idle.every(word) || !word(undo)) return no('case');
  const sound = (p) => !!p && typeof p === 'object' && word(p.id) && (p.gone === true || (p.gone === undefined && few(p.at) && Array.isArray(p.acts) && p.acts.every((x) => Array.isArray(x) && x.length === 2 && few(x[0]) && word(x[1])))); if (![...c.a, ...c.b].every(sound)) return no('play'); if ([...c.a, ...c.b].some((p) => p.gone && p.way !== undefined)) return no('way');
  const plays = merge(c.a, c.b, { idle }); return { ok: true, plays, stands: plays.map((p) => (p.gone ? [] : stand(p.acts, { undo, idle }).map((x) => x[1]))) };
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

const api = { VERSION, EDGE, merge, stand, replay, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['every-move'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'every-move'); }
})();
