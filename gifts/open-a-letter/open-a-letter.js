#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// open-a-letter — a raw email taken apart: who it's from, what it says, and what's in it.
//
//   node open-a-letter.js at CASE.json   CASE {"raw": the whole letter as text}
//
// EDGE: open-a-letter reads what the letter says about itself; it does NOT say whether that's true, doesn't unlock a signed or sealed one, and hands over its web page as it came, so clean that before you show it.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'open-a-letter reads what the letter says about itself; it does NOT say whether that\'s true, doesn\'t unlock a signed or sealed one, and hands over its web page as it came, so clean that before you show it.';
const HELP = 'open-a-letter' + ' ' + VERSION + ' — a raw email taken apart: who it\'s from, what it says, and what\'s in it.' + '\n\n  node open-a-letter.js at CASE.json\n\nCASE   ' + '{"raw": the whole letter as text}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const DEEPEST = 20, CODED = /=\?([^?\s]+)\?([bq])\?([^?\s]*)\?=/gi, raw8 = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
const wire = (x) => { const b = typeof x === 'string' ? new TextEncoder().encode(x) : x; let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };      // one letter for each byte, till a part says how it's written
const hex = (s) => s.replace(/=([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function b64(s) { let out = '', hold = 0, bits = 0; for (const c of s) { const v = B64.indexOf(c); if (v < 0) { if (c === '=') break; continue; } hold = ((hold << 6) | v) & 0xffffff; bits += 6; if (bits >= 8) { bits -= 8; out += String.fromCharCode((hold >> bits) & 255); } } return out; }
function spoken(s, set, shut) { let d; const name = (set || 'utf-8').toLowerCase().split('*')[0]; try { d = new TextDecoder(name === 'us-ascii' ? 'utf-8' : name); } catch (e) { if (shut) shut.push('a way of writing nobody knows: ' + name); d = new TextDecoder('utf-8'); } return d.decode(raw8(s)); }
// words(line) -> a line of a letter's head as a person reads it. =?utf-8?b?...?= is how a letter carries anything that isn't plain English
function words(line) { const s = line.replace(/(=\?[^?\s]+\?[bq]\?[^?\s]*\?=)\s+(?==\?)/gi, '$1'); let out = '', at = 0; for (const m of s.matchAll(CODED)) { out += spoken(s.slice(at, m.index)) + spoken(/b/i.test(m[2]) ? b64(m[3]) : hex(m[3].replace(/_/g, ' ')), m[1]); at = m.index + m[0].length; } return out + spoken(s.slice(at)); }
// people(line) -> [{name, address}]. The line's cut up first and its names read after, so a name that spells an address in code is only ever a name
function people(s) {
  const out = []; let name = '', address = null; const push = () => { if (address === null) { address = name.trim(); name = ''; } if (address) out.push({ name: words(name).trim(), address }); name = ''; address = null; };
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (c === '"') { for (i++; i < s.length && s[i] !== '"'; i++) { if (s[i] === '\\') i++; name += s[i] || ''; } } else if (c === '(') { for (let n = 1; n && ++i < s.length;) { if (s[i] === '\\') i++; else if (s[i] === '(') n++; else if (s[i] === ')') n--; } }
    else if (c === '<') { const e = s.indexOf('>', i); address = s.slice(i + 1, e < 0 ? s.length : e).trim(); i = e < 0 ? s.length : e; } else if (c === ',' || c === ';') push(); else if (c === ':') name = ''; else name += c; }
  push(); return out;
}
function cut(s) { const m = /^\r?\n|\r?\n\r?\n/.exec(s); return m ? [m.index ? s.slice(0, m.index) : '', s.slice(m.index + m[0].length)] : [s, '']; }
function lines(head) { const out = []; for (const line of head.split(/\r?\n/)) { if (/^[ \t]/.test(line) && out.length) { out[out.length - 1][1] += line; continue; } const c = line.indexOf(':'); if (c > 0) out.push([line.slice(0, c).trim().toLowerCase(), line.slice(c + 1).trim()]); } return out; }
// 'text/plain; charset="x"; name*0*=...' -> {v: 'text/plain', of: {charset: 'x', name: ...}}. A long name comes in numbered pieces, some of them in code
function asked(s) {
  const bits = s.match(/(?:"(?:\\[^]|[^"\\])*"|[^;"])+/g) || [''], of = Object.create(null), piece = Object.create(null);
  for (const b of bits.slice(1)) { const m = /^\s*([^=*\s]+)(?:\*(\d+))?(\*)?\s*=\s*([^]*?)\s*$/.exec(b); if (!m) continue; const k = m[1].toLowerCase(), v = /^".*"$/s.test(m[4]) ? m[4].slice(1, -1).replace(/\\([^])/g, '$1') : m[4]; if (m[2] === undefined && !m[3]) { if (!(k in of)) of[k] = words(v); } else (piece[k] = piece[k] || []).push([+(m[2] || 0), !!m[3], v]); }
  for (const k of Object.keys(piece)) { let set = 'utf-8'; const s = piece[k].sort((a, b) => a[0] - b[0]).map(([n, code, v]) => { if (!code) return v; const q = n === 0 && /^([^']*)'[^']*'([^]*)$/.exec(v); if (q) { set = q[1] || set; v = q[2]; } return v.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); }).join(''); of[k] = spoken(s, set); }
  return { v: bits[0].trim().toLowerCase(), of };
}
// letter(raw) -> {from, to, cc, subject, date, when, id, text, html, files: [{name, type, id, bytes}], shut: [what couldn't be read]}. raw: text, or the bytes as they came
function letter(raw) {
  const [head, body] = cut(wire(raw)), top = lines(head), files = [], shut = [], got = { text: null, html: null }, first = (L, k) => (L.find((x) => x[0] === k) || [k, ''])[1];
  (function open(L, s, deep) {
    const has = (k) => asked(first(L, k)), type = has('content-type'), kind = /^[\w.+-]+\/[\w.+-]+$/.test(type.v) ? type.v : 'text/plain'; if (deep >= DEEPEST) { shut.push('too deep'); return; }
    if (kind.startsWith('multipart/') && type.of.boundary) {
      const line = new RegExp('(?:^|\\r?\\n)--' + type.of.boundary.replace(/[^\w]/g, '\\$&') + '(--)?[ \\t]*(?=\\r?\\n|$)', 'g'), marks = [...s.matchAll(line)], end = marks.findIndex((m) => m[1]); if (!marks.length) { shut.push('no parts where it says there are'); return; }
      marks.forEach((m, i) => { if (end >= 0 && i >= end) return; const [h, b] = cut(s.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : s.length).replace(/^\r?\n/, '')); open(lines(h), b, deep + 1); }); return;
    }
    const how = first(L, 'content-transfer-encoding').toLowerCase(), plain = how === 'base64' ? b64(s) : how === 'quoted-printable' ? hex(s.replace(/[ \t]+(?=\r?\n)/g, '').replace(/=\r?\n/g, '')) : s, name = has('content-disposition').of.filename || type.of.name || '', slot = kind === 'text/plain' ? 'text' : kind === 'text/html' ? 'html' : null;
    if (slot && !has('content-disposition').v.startsWith('attachment') && !name && got[slot] === null) got[slot] = spoken(plain, type.of.charset, shut).replace(/\r\n/g, '\n'); else files.push({ name, type: kind, id: first(L, 'content-id').replace(/^<|>$/g, ''), bytes: raw8(plain) });
  })(top, body, 0);
  const date = first(top, 'date'); return { from: people(first(top, 'from')), to: people(first(top, 'to')), cc: people(first(top, 'cc')), subject: words(first(top, 'subject')), date, when: Date.parse(date) || null, id: first(top, 'message-id').replace(/^<|>$/g, ''), text: got.text, html: got.html, files, shut };
}
// at(case) -> {ok, ...the letter}, each file as {name, type, id, size, starts}: how big, and its first eight bytes
function at(c) {
  if (!c || typeof c !== 'object' || typeof c.raw !== 'string') return no('raw'); if (c.raw.length > 5e7) return no('size');
  const l = letter(c.raw); l.files = l.files.map((f) => ({ name: f.name, type: f.type, id: f.id, size: f.bytes.length, starts: [...f.bytes.slice(0, 8)] })); return Object.assign({ ok: true }, l);
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, letter, people, words, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['open-a-letter'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
