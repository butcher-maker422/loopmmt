#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// still-wanted — whether the answer that just came is still the one they're waiting for.
//
//   node still-wanted.js at CASE.json   CASE {"does": [["ask", id], ["leave"], ["got", id]]}
//
// EDGE: still-wanted says whether an answer is still wanted; it does NOT stop the asking, so a late answer still costs what it costs, and a change you asked a server to make is made whether or not anybody's looking.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'still-wanted says whether an answer is still wanted; it does NOT stop the asking, so a late answer still costs what it costs, and a change you asked a server to make is made whether or not anybody\'s looking.';
const HELP = 'still-wanted' + ' ' + VERSION + ' — whether the answer that just came is still the one they\'re waiting for.' + '\n\n' + ''.replace(/~/g, '\n') + '  node still-wanted.js at CASE.json\n\nCASE   ' + '{"does": [["ask", id], ["leave"], ["got", id]]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// place() -> p. One place answers are shown in: a pane, a list, a box under a search. A page with two such places wants two of these
function place() {
  let last = 0, open = 0;
  const p = {
    // ask(still) -> wanted. Call it as you ask. When the answer comes, wanted() says true if it's still the one they're waiting for, and true only once. `still` is yours, and optional: is there still somewhere to put it?
    ask(still = () => true) { const mine = open = ++last; return () => { if (open !== mine || !still()) return false; open = 0; return true; }; },
    // leave(): they've gone somewhere else, and nothing asked so far is wanted        waiting(): is a question open?
    leave() { open = 0; }, waiting: () => open > 0,
    // bring(coming, show, sorry, still): the same for a promise. show(answer) or sorry(error), or neither when it's late. With no `sorry`, an error that's still wanted is thrown on
    bring(coming, show, sorry, still) { const wanted = p.ask(still); return coming.then((x) => { if (wanted()) show(x); }, (e) => { if (!wanted()) return; if (!sorry) throw e; sorry(e); }); },
  }; return p;
}
// at(case) -> {ok, says: [{shown, waiting}]}, one for each thing done. An ask has a name of its own each time
function at(c) {
  if (!c || typeof c !== 'object' || !Array.isArray(c.does)) return no('case'); const p = place(), asked = new Map(), says = []; let on = null;
  for (const d of c.does) {
    if (!Array.isArray(d)) return no('step'); const [what, id] = d; let shown = null;
    if (what === 'ask') { if (typeof id !== 'string' || !id) return no('step'); if (asked.has(id)) return no('twice'); asked.set(id, p.ask()); on = id; }
    else if (what === 'leave') p.leave(); else if (what === 'got' && asked.has(id)) { if (asked.get(id)()) shown = id; } else return no('step');
    says.push({ shown, waiting: p.waiting() ? on : null });
  } return { ok: true, says };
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

const api = { VERSION, EDGE, place, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['still-wanted'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'still-wanted'); }
})();
