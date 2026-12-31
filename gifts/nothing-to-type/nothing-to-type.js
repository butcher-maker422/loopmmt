#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// nothing-to-type — is there anywhere on this page a person could type? Give it one HTML page and it lists every place somebody could type, choose,
// hand over a file or be asked for a secret, and everything that could add such a place later without the page's own words showing it: a script, a
// frame, a handler on a tag. A page with none of them is clear.
//
// Born from a letter that says "we'll never ask for your password". Anybody can copy such a letter. What a copy needs is a page behind its link with
// somewhere to type, so ours must never have one, and that has to be looked at and not remembered.
//
//   node nothing-to-type.js look <page.html>   one answer, one JSON line; exit 0 clear · 3 not clear, or it couldn't be read as a whole page
//   node nothing-to-type.js look -             the same, from stdin
//   node nothing-to-type.js --help
//
// nothing-to-type lists every place on one HTML page where a person could type, choose, hand over a file or be asked for a secret,
// and everything on it that could add such a place later; it does
// NOT open the links, frames, scripts or style sheets the page names, run anything, judge what the words ask for, or say that a page is honest.
//
// MIT License. No dependencies. No network, no clock, no randomness. The one file it's given is read, and nothing is written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'nothing-to-type lists every place on one HTML page where a person could type, choose, hand over a file or be asked for a secret, and everything on it that could add such a place later; it does NOT open the links, frames, scripts or style sheets the page names, run anything, judge what the words ask for, or say that a page is honest.';

// ── gift-blocks ──
/* >>> gift-block caller-reader · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* caller-reader: read a caller's JSON-shaped value without running the caller's code. Every value is read once, from
   its own property descriptor (a value behind a getter is no value); a record's own keys must be exactly the ones
   asked for, enumerable or not, and a symbol key is no key; keys come back in UTF-16 code-unit order; a list's length
   must be a safe whole number and the list is read index by index (a hole is no list). A Proxy is outside the promise:
   its traps are the caller's own code and reflection must call them, so whatever they answer is judged like any value,
   and a trap that throws (or a revoked Proxy) is no value, refused at its place by the caller, never thrown.
   Callers walk a map key by key: keys(o), then own(o, k) for each key after its key law holds, so an earlier broken
   law always wins over a later value. Joins: palette-binding (where it was first written, after that Gift's first
   outside read), style-check (whose first outside read hardened it), lattice-lookup. */
const isList = (v) => { try { return Array.isArray(v); } catch (e) { return null; } };   // a revoked Proxy throws: neither
const isObj = (v) => v !== null && typeof v === 'object' && isList(v) === false;
const ABSENT = Symbol('absent');
// A Proxy's traps are the caller's own code, and reflection must call them, so a Proxy is outside the promise that no
// caller code runs: whatever its traps answer is judged like any value, and a trap that throws (or a revoked Proxy)
// is no value, refused at its place, never thrown. For plain objects and arrays no caller code ever runs.
function own(o, k) {   // kills: reader-getter (the descriptor, never o[k])
  let d;
  try { d = Reflect.getOwnPropertyDescriptor(o, k); } catch (e) { return ABSENT; }
  return d !== undefined && 'value' in d ? d.value : ABSENT;
}
// the own string keys of o, enumerable or not, in UTF-16 code-unit order; null when o has a symbol key or cannot be read
function keys(o) {
  let k;
  try { k = Reflect.ownKeys(o); } catch (e) { return null; }   // kills: reader-own-keys (every own key, not Object.keys)
  if (k.some((x) => typeof x !== 'string')) return null;
  return k.slice().sort();
}
// a record: own keys exactly ks, each a plain value; else null
function record(o, ks) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null || k.length !== ks.length || !k.every((x, i) => x === ks[i])) return null;
  const out = {};
  for (const x of ks) { const v = own(o, x); if (v === ABSENT) return null; out[x] = v; }
  return out;
}
// a list of lo..hi entries, its length a safe whole number, read by index; a hole or a getter at an index is no list;
// other own keys are never read
function list(a, lo, hi) {
  if (!isList(a)) return null;
  const n = own(a, 'length');
  if (!Number.isSafeInteger(n) || n < lo || n > hi) return null;   // kills: reader-length (NaN passes both bounds)
  const out = [];
  for (let i = 0; i < n; i++) { const v = own(a, String(i)); if (v === ABSENT) return null; out.push(v); }
  return out;
}
/* <<< gift-block caller-reader <<< */
// ── gift-blocks: canonical ──
/* >>> gift-block plain-canonical · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* plain-canonical: canonical JSON of a plain value, read without running the caller's code. Needs the caller-reader
   block above it (isList, isObj, own, keys, ABSENT). Every value is read once from its own property descriptor; a
   record's keys are all its own string keys, enumerable or not, in UTF-16 code-unit order; a list is read index by
   index under a safe whole-number length. Anything that is not plain JSON — a value behind a getter, a symbol key, a
   hole, a number that is not finite, a function, a nesting past 256, a Proxy whose trap throws — makes the answer
   null, never a throw and never a guess. A gift's own answers are plain, so they always serialize. Joins: use-map and
   roof-plan (written after use-map's first outside read, finding 1: the exported serializer ran a caller's getter,
   map method and species). */
function canonical(v) { return plainCanon(v, 0); }
function plainCanon(v, depth) {
  if (depth > 256) return null;
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') return Number.isFinite(v) ? JSON.stringify(v) : null;
  if (isList(v) === true) {
    const n = own(v, 'length');
    if (!Number.isSafeInteger(n) || n < 0) return null;
    const parts = [];
    for (let i = 0; i < n; i++) {
      const x = own(v, String(i));
      const s = x === ABSENT ? null : plainCanon(x, depth + 1);
      if (s === null) return null;
      parts.push(s);
    }
    return '[' + parts.join(',') + ']';
  }
  if (isObj(v)) {
    const k = keys(v);
    if (k === null) return null;
    const parts = [];
    for (const key of k) {
      const x = own(v, key);
      const s = x === ABSENT ? null : plainCanon(x, depth + 1);
      if (s === null) return null;
      parts.push(JSON.stringify(key) + ':' + s);
    }
    return '{' + parts.join(',') + '}';
  }
  return null;
}
/* <<< gift-block plain-canonical <<< */
// ── gift-blocks: write ──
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

const KINDS = Object.freeze(['type', 'choose', 'file', 'secret', 'unseen']);
const REASONS = Object.freeze(['not-a-string', 'empty', 'unfinished-comment', 'unfinished-tag']);

// Raw text: nothing inside these is a tag, until their own end tag.
const RAW = Object.freeze(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes']);
// An input of one of these types is pressed or carried, and nobody puts anything in it.
const PRESSED = Object.freeze(['hidden', 'submit', 'button', 'reset', 'image']);
const CHOSEN = Object.freeze(['checkbox', 'radio', 'color', 'range', 'date', 'datetime-local', 'month', 'week', 'time']);
const TYPED_ROLES = Object.freeze(['textbox', 'searchbox', 'combobox', 'spinbutton']);
const LOADS = Object.freeze(['iframe', 'frame', 'object', 'embed', 'applet', 'portal']);
const SECRETS = /^(?:current-password|new-password|one-time-code|cc-(?:name|number|exp|exp-month|exp-year|csc|type))$/;
const SPACE = /[\t\n\f\r ]/;
const lower = (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());                 // ASCII only, as HTML does

/* A value as a browser would read it: numbers written as references are turned back, and the few names that can hide a script address. */
function plain(v) {
  return v.replace(/&#(?:x([0-9a-f]+)|([0-9]+));?/gi, (all, h, d) => { const n = parseInt(h || d, h ? 16 : 10); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd'; })
    .replace(/&(tab|newline|colon);/gi, (all, n) => ({ tab: '\t', newline: '\n', colon: ':' })[lower(n)]);
}
const isScriptAddress = (v) => /^javascript:/i.test(plain(v).replace(/[\u0000-\u0020]/g, ''));

/* tags — every start tag in the text, in order, the way a browser finds them. `raw` false reads the inside of raw text as tags too. */
function tags(html, raw) {
  const out = []; const n = html.length; let i = 0;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0 || lt + 1 >= n) break;
    const c = html[lt + 1];
    if (html.startsWith('<!--', lt)) {                                             // <!--> and <!---> are whole comments: what follows them is the page again
      if (html[lt + 4] === '>') { i = lt + 5; continue; }
      if (html.startsWith('->', lt + 4)) { i = lt + 6; continue; }
      const a = html.indexOf('-->', lt + 4); const b = html.indexOf('--!>', lt + 4);
      if (a < 0 && b < 0) return { tags: out, open: 'comment' };
      i = b >= 0 && (a < 0 || b < a) ? b + 4 : a + 3; continue;
    }
    if (c === '!' || c === '?' || (c === '/' && !/[A-Za-z]/.test(html[lt + 2] || ''))) {
      const e = html.indexOf('>', lt + 2); if (e < 0) return { tags: out, open: 'comment' };
      i = e + 1; continue;
    }
    const closing = c === '/'; let j = lt + (closing ? 2 : 1);
    if (!/[A-Za-z]/.test(html[j])) { i = lt + 1; continue; }
    const from = j; while (j < n && !SPACE.test(html[j]) && html[j] !== '/' && html[j] !== '>') j += 1;
    const name = lower(html.slice(from, j)); const attrs = new Map(); let done = false;
    while (j < n) {
      while (j < n && (SPACE.test(html[j]) || html[j] === '/')) j += 1;
      if (j >= n) break;
      if (html[j] === '>') { done = true; j += 1; break; }
      const k = j; j += 1; while (j < n && !SPACE.test(html[j]) && html[j] !== '/' && html[j] !== '>' && html[j] !== '=') j += 1;       // a name may begin with =
      const key = lower(html.slice(k, j)); let value = '';
      let p = j; while (p < n && SPACE.test(html[p])) p += 1;
      if (html[p] === '=') {
        p += 1; while (p < n && SPACE.test(html[p])) p += 1;
        const q = html[p];
        if (q === '"' || q === "'") { const e = html.indexOf(q, p + 1); if (e < 0) { j = n; break; } value = html.slice(p + 1, e); j = e + 1; }
        else { const f = p; while (p < n && !SPACE.test(html[p]) && html[p] !== '>') p += 1; value = html.slice(f, p); j = p; }
      }
      if (!attrs.has(key)) attrs.set(key, value);                                  // the first one counts
    }
    if (!done) return { tags: out, open: 'tag' };
    i = j;
    if (closing) continue;
    const tag = { at: lt, name, attrs, text: '' }; out.push(tag);
    if (raw && RAW.includes(name)) {
      const m = new RegExp('</' + name + '(?=[\\t\\n\\f\\r />])', 'i').exec(html.slice(i));
      if (!m) return { tags: out, open: 'tag' };
      tag.text = html.slice(i, i + m.index); i += m.index;
    }
  }
  return { tags: out, open: null };
}

/* What one tag asks of a person: a list of kinds, most of the time empty. */
function asks(t) {
  const a = (k) => (t.attrs.has(k) ? plain(t.attrs.get(k)) : null); const word = (k) => lower((a(k) || '').trim()); const out = [];
  if (t.name === 'input') {
    const type = lower(a('type') || '');
    if (!PRESSED.includes(type)) {
      const secret = type === 'password' || word('autocomplete').split(/\s+/).some((w) => SECRETS.test(w));
      out.push(secret ? 'secret' : type === 'file' ? 'file' : CHOSEN.includes(type) ? 'choose' : 'type');
    }
  } else if (t.name === 'textarea' || t.name === 'isindex') out.push('type');
  else if (t.name === 'select' || t.name === 'keygen') out.push('choose');
  if (t.attrs.has('contenteditable') && word('contenteditable') !== 'false') out.push('type');
  if (t.name !== 'input' && t.name !== 'textarea' && TYPED_ROLES.includes(word('role').split(/\s+/)[0])) out.push('type');
  if (/user-modify\s*:\s*read-write/i.test(t.name === 'style' ? t.text : a('style') || '')) out.push('type');
  if (t.name === 'script' || LOADS.includes(t.name)) out.push('unseen');
  for (const [k, v] of t.attrs) if ((/^on[a-z]/.test(k)) || (['href', 'src', 'action', 'formaction', 'data', 'xlink:href', 'to', 'values'].includes(k) && isScriptAddress(v))) { out.push('unseen'); break; }
  if (t.name === 'meta' && word('http-equiv') === 'refresh' && isScriptAddress((a('content') || '').replace(/^[^=]*=\s*['"]?/, ''))) out.push('unseen');
  return [...new Set(out)];
}

/* look(html) -> { ok: true, clear, asks: [{ at, kind, line, tag }], elsewhere: [names of files it named and this didn't read] } | { ok: false, reason } */
function look(html) {
  if (typeof html !== 'string') return { ok: false, reason: 'not-a-string' };
  if (html.trim() === '') return { ok: false, reason: 'empty' };
  const first = tags(html, true); let seen = first.tags; let { open } = first;
  if (seen.some((t) => t.name === 'svg' || t.name === 'math')) {                   // in a drawing, <title> and <style> hold tags: read it both ways, and believe the worse
    const second = tags(html, false); const have = new Set(seen.map((t) => t.at));
    seen = [...seen, ...second.tags.filter((t) => !have.has(t.at))].sort((x, y) => x.at - y.at);
  }
  if (open !== null) return { ok: false, reason: 'unfinished-' + open };
  const lines = []; for (let p = html.indexOf('\n'); p >= 0; p = html.indexOf('\n', p + 1)) lines.push(p);
  const lineOf = (at) => { let lo = 0; let hi = lines.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (lines[mid] < at) lo = mid + 1; else hi = mid; } return lo + 1; };
  const found = []; for (const t of seen) for (const kind of asks(t)) found.push({ at: t.at, kind, line: lineOf(t.at), tag: t.name });
  const elsewhere = seen.filter((t) => t.name === 'link' && /(?:^|\s)stylesheet(?:\s|$)/i.test(t.attrs.get('rel') || '')).map((t) => plain(t.attrs.get('href') || ''));
  return { ok: true, clear: found.length === 0, asks: found, elsewhere };
}

const HELP = [
  'nothing-to-type ' + VERSION + ' — is there anywhere on this page a person could type?',
  '',
  '  node nothing-to-type.js look <page.html>   one answer as one JSON line; exit 0 clear, 3 not clear or not readable',
  '  node nothing-to-type.js look -             the same, from stdin',
  '  node nothing-to-type.js --help',
  '',
  'An answer: {"asks":[{"at","kind","line","tag"}],"clear":true|false,"elsewhere":[...],"ok":true}',
  '  kind: "type" · "choose" · "file" · "secret" (a password, a code from a text, a card) · "unseen" (a script, a frame or a',
  '  handler: something this page could turn into any of the others). elsewhere: style sheets it names, which were not read.',
  'A refusal: {"ok":false,"reason":R}, R one of: ' + REASONS.join(', '),
  '',
  EDGE,
  '',
].join('\n');

function main(argv) {
  if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h')) { fullWrite(HELP, 1, 'nothing-to-type'); return; }
  if (argv.length === 2 && argv[0] === 'look') {
    let text;
    try { text = require('fs').readFileSync(argv[1] === '-' ? 0 : argv[1], 'utf8'); } catch (e) { process.stderr.write('nothing-to-type: ' + argv[1] + " can't be read (" + e.code + ')\n'); process.exitCode = 2; return; }
    const a = look(text);
    fullWrite(canonical(a) + '\n', 1, 'nothing-to-type');
    if (!a.ok || !a.clear) process.exitCode = process.exitCode || 3;
    return;
  }
  process.stderr.write(HELP);
  process.exitCode = 2;
}

const API = Object.freeze({ look, canonical, KINDS, REASONS, VERSION, EDGE });

if (typeof module !== 'undefined' && module && module.exports) {
  module.exports = API;
  if (require.main === module) main(process.argv.slice(2));
} else if (typeof window !== 'undefined') {
  window.ForestGifts = window.ForestGifts || {};
  window.ForestGifts['nothing-to-type'] = API;
}
})();
