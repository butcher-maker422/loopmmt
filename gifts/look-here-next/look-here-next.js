#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// look-here-next — tells you which explanations still fit what you've seen, and which thing to go check next.
//
//   look(c) -> the same answer, for a program
//   node look-here-next.js at CASE.json   CASE {causes: {name: how common, ...}, clues: {name: {odds: {cause: 0 to 1, ...}, cost}, ...}, seen: {clue: true or false, ...}}
//
// EDGE: look-here-next is only as good as the chances you give it; it does NOT know about an explanation you left off the list, and it takes clues one at a time, so two that always come together count twice.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'look-here-next is only as good as the chances you give it; it does NOT know about an explanation you left off the list, and it takes clues one at a time, so two that always come together count twice.';
const HELP = 'look-here-next' + ' ' + VERSION + ' — tells you which explanations still fit what you\'ve seen, and which thing to go check next.' + '\n\n' + '  look(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node look-here-next.js at CASE.json\n\nCASE   ' + '{causes: {name: how common, ...}, clues: {name: {odds: {cause: 0 to 1, ...}, cost}, ...}, seen: {clue: true or false, ...}}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const doubt = (S) => -S.reduce((t, x) => t + (x > 0 ? x * Math.log2(x) : 0), 0) + 0;      // in bits: 0 is certain, 1 is a coin nobody's looked at
function look(c) {
  if (!plain(c)) return no('case'); const { causes, clues } = c, seen = c.seen === undefined ? {} : c.seen, size = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!plain(causes) || !Object.keys(causes).length || !Object.values(causes).every(size)) return no('causes'); if (!plain(clues) || !Object.values(clues).every(plain)) return no('clues'); const names = Object.keys(causes), ids = Object.keys(clues);
  if (!ids.every((id) => plain(clues[id].odds) && Object.keys(clues[id].odds).length === names.length && names.every((k) => own(clues[id].odds, k) && typeof clues[id].odds[k] === 'number' && clues[id].odds[k] >= 0 && clues[id].odds[k] <= 1))) return no('odds'); if (!ids.every((id) => clues[id].cost === undefined || size(clues[id].cost))) return no('cost');
  if (!plain(seen) || !Object.keys(seen).every((id) => own(clues, id) && typeof seen[id] === 'boolean')) return no('seen');
  const all = names.reduce((t, k) => t + causes[k], 0), share = names.map((k) => causes[k] / all);
  for (const id of ids) if (own(seen, id)) names.forEach((k, i) => { const o = clues[id].odds[k]; share[i] *= seen[id] ? o : 1 - o; });
  const fits = share.reduce((t, x) => t + x, 0), now = fits > 0 ? share.map((x) => x / fits) : share, top = (S) => { let b = 0; S.forEach((x, i) => { if (x > S[b]) b = i; }); return S[b] > 0 ? names[b] : null; };
  const next = []; for (const id of ids) {
    if (own(seen, id)) continue; const O = names.map((k) => clues[id].odds[k]), p = now.reduce((t, x, i) => t + x * O[i], 0), given = (q, f) => (q > 0 ? now.map((x, i) => x * f(O[i]) / q) : now.map(() => 0)), yes = given(p, (o) => o), not = given(1 - p, (o) => 1 - o);
    const worth = Math.max(0, doubt(now) - (p * doubt(yes) + (1 - p) * doubt(not))); next.push({ clue: id, worth, per: worth / (clues[id].cost === undefined ? 1 : clues[id].cost), chance: p, ifYes: top(yes), ifNot: top(not) });
  }
  if (!(fits > 0)) next.length = 0; const by = (f) => (a, b) => (Math.abs(f(a, b)) > 1e-12 ? f(a, b) : 0);      // ties keep the order you gave them in
  return { ok: true, left: names.map((cause, i) => ({ cause, share: now[i] })).filter((x) => x.share > 0).sort(by((a, b) => b.share - a.share)), none: !(fits > 0), fits, doubt: doubt(now), next: next.sort(by((a, b) => b.per - a.per)) };
}
const at = look;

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

const api = { VERSION, EDGE, at, look };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['look-here-next'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'look-here-next'); }
})();
