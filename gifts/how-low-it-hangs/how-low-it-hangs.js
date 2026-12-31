#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// how-low-it-hangs — tells you how low a line hangs between two hooks, or how much line you need for it to hang as low as you want, and how hard it pulls.
//
//   hang(c) -> the same answer, for a program
//   node how-low-it-hangs.js at CASE.json   CASE {across: how far apart the hooks are on the level, rise: how much higher the far one is, long: how much line, or dip: how far it should hang under a straight line, weight: of one unit of line, points: how many pieces to draw it in}
//
// EDGE: how-low-it-hangs is for a line that bends freely and doesn't stretch, with nothing hung in the middle and no wind; it does NOT say whether a hook will hold, and it's not for anything a person hangs from.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'how-low-it-hangs is for a line that bends freely and doesn\'t stretch, with nothing hung in the middle and no wind; it does NOT say whether a hook will hold, and it\'s not for anything a person hangs from.';
const HELP = 'how-low-it-hangs' + ' ' + VERSION + ' — tells you how low a line hangs between two hooks, or how much line you need for it to hang as low as you want, and how hard it pulls.' + '\n\n' + '  hang(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node how-low-it-hangs.js at CASE.json\n\nCASE   ' + '{across: how far apart the hooks are on the level, rise: how much higher the far one is, long: how much line, or dip: how far it should hang under a straight line, weight: of one unit of line, points: how many pieces to draw it in}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o), num = Number.isFinite, more = (v) => num(v) && v > 0;
const extra = (u) => (u < 0.5 ? u * u / 6 * (1 + u * u / 20 * (1 + u * u / 42 * (1 + u * u / 72 * (1 + u * u / 110 * (1 + u * u / 156))))) : Math.sinh(u) / u - 1);      // sinh(u)/u less 1. On a tight line that's a very small number, and taking 1 from something near 1 would lose it
function hang(c) {
  if (!plain(c)) return no('case'); const { across } = c, rise = c.rise === undefined ? 0 : c.rise; if (!more(across)) return no('across'); if (!num(rise)) return no('rise');
  const byLong = c.long !== undefined; if (byLong === (c.dip !== undefined) || !more(byLong ? c.long : c.dip)) return no('ask'); const straight = Math.hypot(across, rise); if (byLong) { const { long } = c; if (!(long > straight)) return no('long'); }
  if (c.weight !== undefined && !more(c.weight)) return no('weight'); if (c.points !== undefined && !(Number.isInteger(c.points) && c.points > 0 && c.points <= 10000)) return no('points');
  // the curve is y = a cosh((x - x0) / a). u is half the way across over a: 0 for a tight line, and big for a deep loop
  const curve = (u, long) => { const a = across / 2 / u, x0 = across / 2 - a * Math.atanh(rise / long), high = (x) => 2 * a * Math.sinh(x / 2 / a) * Math.sinh((x - 2 * x0) / 2 / a), x = x0 + a * Math.asinh(rise / across); return { a, x0, high, long, dip: rise / across * x - high(x) }; };      // high is how far over the near hook. The dip's where it runs the same way as the straight line does
  const halve = (a, b, low) => { for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (m === a || m === b) break; if (low(m)) a = m; else b = m; } return b; }, reach = (u) => { const g = extra(u); return curve(u, Math.sqrt(straight ** 2 + across ** 2 * g * (2 + g))); };
  let got, b = 1; if (byLong) { const { long } = c, want = (long - straight) * (long + straight) / across ** 2, low = (u) => { const g = extra(u); return g * (2 + g) < want; }; while (low(b)) b *= 2; got = curve(halve(0, b, low), long); }
  else { for (;;) { if (reach(b).dip < c.dip) b *= 2; else break; } got = reach(halve(0, b, (u) => reach(u).dip < c.dip)); }
  const { a, x0, high } = got, at = x0 <= 0 ? 0 : x0 >= across ? across : x0, out = { ok: true, long: got.long, dip: got.dip, low: { at, down: at === 0 ? 0 : -(at === across ? rise : high(at)) } };
  if (c.weight !== undefined) out.pull = { near: c.weight * a * Math.cosh(x0 / a), far: c.weight * a * Math.cosh((across - x0) / a), level: c.weight * a };
  if (c.points !== undefined) out.points = Array.from({ length: c.points + 1 }, (_, i) => { const x = i * across / c.points; return [x, i === 0 ? 0 : i === c.points ? rise : high(x)]; }); return out;
}
const at = hang;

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

const api = { VERSION, EDGE, at, hang };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['how-low-it-hangs'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'how-low-it-hangs'); }
})();
