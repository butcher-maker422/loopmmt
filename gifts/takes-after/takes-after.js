#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// takes-after — tells you every way two parents' young could look, how often, and what each could be carrying that doesn't show.
//
//   young(c) -> the same answer, for a program
//   node takes-after.js at CASE.json   CASE {mother: {gene: [one, other], ...}, father: the same genes, looks: [{if: {gene: [what it has], ...}, is}, ..., {is}], lost: [{if, why}], where: {gene: {on, at}}, litter}
//
// EDGE: takes-after knows only the genes and rules you give it; it does NOT do genes tied to sex, or things like height that hundreds of genes share, and no new mutation ever turns up.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'takes-after knows only the genes and rules you give it; it does NOT do genes tied to sex, or things like height that hundreds of genes share, and no new mutation ever turns up.';
const HELP = 'takes-after' + ' ' + VERSION + ' — tells you every way two parents\' young could look, how often, and what each could be carrying that doesn\'t show.' + '\n\n' + '  young(c) -> the same answer, for a program~'.replace(/~/g, '\n') + '  node takes-after.js at CASE.json\n\nCASE   ' + '{mother: {gene: [one, other], ...}, father: the same genes, looks: [{if: {gene: [what it has], ...}, is}, ..., {is}], lost: [{if, why}], where: {gene: {on, at}}, litter}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o), word = (w) => typeof w === 'string' && w !== '';
const count = (L, w) => L.filter((x) => x === w).length, fits = (want, S) => Object.keys(want).every((g) => want[g].every((w) => count(want[g], w) <= count(S[g], w)));
const MOST = 8;      // genes. Every one more is four times the work
function young(c) {
  if (!plain(c)) return no('case'); const { mother, father, looks } = c, lost = c.lost === undefined ? [] : c.lost, where = c.where === undefined ? {} : c.where, two = (P) => plain(P) && Object.values(P).every((L) => Array.isArray(L) && L.length === 2 && L.every(word));
  if (!two(mother) || !Object.keys(mother).length) return no('mother'); const genes = Object.keys(mother); if (!two(father) || Object.keys(father).length !== genes.length || !genes.every((g) => own(father, g))) return no('father'); if (genes.length > MOST) return no('many');
  const asks = (w) => plain(w) && Object.keys(w).length > 0 && Object.keys(w).every((g) => own(mother, g) && Array.isArray(w[g]) && (w[g].length === 1 || w[g].length === 2) && w[g].every(word));
  if (!Array.isArray(looks) || !looks.length || !looks.every((x, i) => plain(x) && word(x.is) && (i === looks.length - 1 ? x.if === undefined : asks(x.if)))) return no('looks'); if (!Array.isArray(lost) || !lost.every((x) => plain(x) && asks(x.if) && word(x.why))) return no('lost');
  if (!plain(where) || !Object.keys(where).every((g) => own(mother, g) && plain(where[g]) && word(where[g].on) && Number.isFinite(where[g].at))) return no('where'); if (c.litter !== undefined && !(Number.isInteger(c.litter) && c.litter > 0)) return no('litter');
  // the ones with a place, in order along each chromosome, and then the ones that go their own way
  const put = genes.filter((g) => own(where, g)).sort((a, b) => (where[a].on === where[b].on ? where[a].at - where[b].at : where[a].on < where[b].on ? -1 : 1)), K = put.concat(genes.filter((g) => !own(where, g)));
  const part = K.map((g, i) => { const p = own(where, g) && where[g], q = i > 0 && own(where, K[i - 1]) && where[K[i - 1]]; return p && q && p.on === q.on ? (1 - Math.exp(-2 * Math.abs(p.at - q.at) / 100)) / 2 : 0.5; });
  // every half a parent could hand down, and how often. w is which of its two strands it's reading from
  const halves = (P) => { let L = [{ have: [], w: 0, q: 0.5 }, { have: [], w: 1, q: 0.5 }]; const merge = (rows, key) => { const sum = new Map(); for (const x of rows) { if (!(x.q > 0)) continue; const k = key(x), was = sum.get(k); if (was) was.q += x.q; else sum.set(k, x); } return [...sum.values()]; };
    K.forEach((g, i) => { const next = []; for (const x of L) { const out = [0, 0]; out[x.w] += 1 - part[i]; out[1 - x.w] += part[i]; out.forEach((f, w) => next.push({ have: x.have.concat(P[g][w]), w, q: x.q * f })); } L = merge(next, (x) => JSON.stringify([x.have, x.w])); }); return merge(L, (x) => JSON.stringify(x.have)); };
  const rows = new Map(), whys = new Map(), A = halves(mother), B = halves(father); let gone = 0;
  for (const a of A) for (const b of B) {
    const q = a.q * b.q, S = Object.fromEntries(K.map((g, i) => [g, [a.have[i], b.have[i]]])), dead = lost.find((x) => fits(x.if, S)); if (dead) whys.set(dead.why, (whys.get(dead.why) || 0) + q);
    if (dead) { gone += q; continue; } const is = looks.find((x) => x.if === undefined || fits(x.if, S)).is; if (!rows.has(is)) rows.set(is, { q: 0, has: new Map(genes.map((g) => [g, new Map()])) });
    const r = rows.get(is); r.q += q; for (const g of genes) for (const w of new Set(S[g])) r.has.get(g).set(w, (r.has.get(g).get(w) || 0) + q);
  }
  const place = (is) => looks.findIndex((x) => x.is === is), sorted = (M) => [...M].sort((x, y) => (x[0] < y[0] ? -1 : 1));
  const out = [...rows].map(([is, r]) => { const share = r.q / (1 - gone), one = { is, share, carries: Object.fromEntries(genes.map((g) => [g, Object.fromEntries(sorted(r.has.get(g)).map(([w, n]) => [w, n / r.q]))])) }; if (c.litter !== undefined) one.any = 1 - (1 - share) ** c.litter; return one; });
  return { ok: true, looks: out.sort((a, b) => (Math.abs(b.share - a.share) > 1e-12 ? b.share - a.share : place(a.is) - place(b.is))), lost: { share: out.length ? gone : 1, why: sorted(whys).map(([why, share]) => ({ why, share })) } };
}
const at = young;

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

const api = { VERSION, EDGE, at, young };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['takes-after'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) { let said = ''; const code = cli(process.argv.slice(2), (s) => { said += s; }, (s) => process.stderr.write(s)); if (code) process.exitCode = code; if (said) fullWrite(said, 1, 'takes-after'); }
})();
