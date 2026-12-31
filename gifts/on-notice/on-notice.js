#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// on-notice — what's ready to be let go for good, what's still waiting, and what came off the list.
//
//   node on-notice.js at CASE.json   CASE {"today": "2027-01-30", "wait": days, "asked": [{"id", "print": a fingerprint of the exact thing, "by": who asked, "since": the day somebody else wrote it down, or null, "back": where a copy is, or null}, ...], "now": {id: {"print", "using": who's using it, or left out}}, "signed": left out, or {"by", "list": [{"id", "print", "back"}, ...]}}
//
// EDGE: on-notice says what may go; it does NOT delete anything, and it can't tell whether a date, a fingerprint or a name you give it is true.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'on-notice says what may go; it does NOT delete anything, and it can\'t tell whether a date, a fingerprint or a name you give it is true.';
const HELP = 'on-notice' + ' ' + VERSION + ' — what\'s ready to be let go for good, what\'s still waiting, and what came off the list.' + '\n\n' + ''.replace(/~/g, '\n') + '  node on-notice.js at CASE.json\n\nCASE   ' + '{"today": "2027-01-30", "wait": days, "asked": [{"id", "print": a fingerprint of the exact thing, "by": who asked, "since": the day somebody else wrote it down, or null, "back": where a copy is, or null}, ...], "now": {id: {"print", "using": who\'s using it, or left out}}, "signed": left out, or {"by", "list": [{"id", "print", "back"}, ...]}}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MOST = 10000, DAY = 86400000, thing = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), text = (x) => typeof x === 'string' && x.trim() !== '';
// a day as a count of days, or null when there's no such day
const day = (s) => { const n = typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN; return Number.isNaN(n) || new Date(n).toISOString().slice(0, 10) !== s ? null : n / DAY; };
const named = (n) => new Date(n * DAY).toISOString().slice(0, 10), off = (ask, why) => ({ id: ask.id, is: 'off', why });
// standing(ask, now, today, wait) -> {id, is: 'waiting' and until, 'ready', or 'off' and why}. today is a day's words
function standing(ask, now, today, wait) { return stand(ask, now, day(today), wait); }
function stand(ask, now, today, wait) {
  if (!Object.hasOwn(now, ask.id)) return off(ask, 'gone');
  const is = now[ask.id];
  if (is.print !== ask.print) return off(ask, 'changed');
  if (is.using) return off(ask, 'in use');
  if (ask.since === null) return { id: ask.id, is: 'waiting', until: null };
  const until = day(ask.since) + wait;
  return today >= until ? { id: ask.id, is: 'ready' } : { id: ask.id, is: 'waiting', until: named(until) };
}
// what the signature lets go: all of what was signed, or none of it
function signing(signed, asked, ready) {
  const hold = (held, which) => ({ go: [], held, which });
  if (signed === undefined) return hold('unsigned', []);
  const own = signed.list.filter((s) => asked.some((a) => a.id === s.id && a.by === signed.by)).map((s) => s.id);
  if (own.length) return hold('own ask', own);
  const moved = signed.list.filter((s) => !ready.some((r) => r.id === s.id && r.print === s.print && r.back === s.back)).map((s) => s.id);
  if (moved.length) return hold('moved', moved);
  return { go: signed.list.map((s) => s.id), held: null, which: [] };
}
const kept = (b) => b === null || text(b);
// at(case) -> {ok, things: one for each asked, ready: the list to sign, go: what may go now, held: why nothing goes, which: the ones that hold it}
function at(c) {
  if (!thing(c)) return no('case'); const today = day(c.today); if (today === null) return no('today'); if (!Number.isInteger(c.wait) || c.wait < 1 || c.wait > 36500) return no('wait');
  if (!Array.isArray(c.asked)) return no('asked'); if (c.asked.length > MOST) return no('too-many');
  if (!c.asked.every((a) => thing(a) && [a.id, a.print, a.by].every(text) && kept(a.back))) return no('asked');
  for (const a of c.asked) { const since = a.since === null ? null : day(a.since); if (a.since !== null && since === null) return no('since'); if (since !== null && since > today) return no('since'); }
  if (new Set(c.asked.map((a) => a.id)).size !== c.asked.length) return no('twice');
  if (!thing(c.now) || !Object.values(c.now).every((n) => thing(n) && text(n.print) && (n.using === undefined || text(n.using)))) return no('now');
  const s = c.signed; if (s !== undefined && !(thing(s) && text(s.by) && Array.isArray(s.list) && s.list.length && s.list.length <= MOST && s.list.every((r) => thing(r) && text(r.id) && text(r.print) && kept(r.back)) && new Set(s.list.map((r) => r.id)).size === s.list.length)) return no('signed');
  const things = c.asked.map((a) => stand(a, c.now, today, c.wait)), ready = c.asked.filter((a, i) => things[i].is === 'ready').map((a) => ({ id: a.id, print: a.print, back: a.back }));
  return Object.assign({ ok: true, things, ready }, signing(s, c.asked, ready));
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

const api = { VERSION, EDGE, standing, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['on-notice'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'on-notice'); }
})();
