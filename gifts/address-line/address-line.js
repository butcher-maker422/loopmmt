#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// address-line — who a letter is from or going to, read out of the line a stranger wrote.
//
//   node address-line.js at CASE.json   CASE {"lines": ["a To, Cc or From line", ...]}
//
// EDGE: address-line reads what the line says; it does NOT know whether the mailbox exists, or whether the letter really came from there.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'address-line reads what the line says; it does NOT know whether the mailbox exists, or whether the letter really came from there.';
const HELP = 'address-line' + ' ' + VERSION + ' — who a letter is from or going to, read out of the line a stranger wrote.' + '\n\n  node address-line.js at CASE.json\n\nCASE   ' + '{"lines": ["a To, Cc or From line", ...]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const ADDRESS = /^[^\s<>@,;:"()[\]\\\x00-\x20\x7f]+@[^\s<>@,;:"()[\]\\\x00-\x20\x7f]+$/, MOST = 1000000;
// walk(text, on) calls on(char, plain, open, quote): open is outside quotes and comments; plain is outside <angles> too; quote is in quotes or a quote mark. It answers whether every quote and comment closed.
// A backslash inside quotes or a comment hides the next character (RFC 5322 3.2.1), so `(\)` is a comment still open.
function walk(text, on) {
  let quoted = false, angle = false, depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if ((quoted || depth) && c === '\\') { on(c, false, false, quoted); i += 1; if (i < text.length) on(text[i], false, false, quoted); continue; }
    if (c === '"' && !depth) { quoted = !quoted; on(c, false, false, true); continue; }
    if (!quoted && !angle && c === '(') { depth += 1; on(c, false); continue; }
    if (!quoted && depth && c === ')') { depth -= 1; on(c, false); continue; }
    if (!quoted && !depth && c === '<') angle = true;
    on(c, !quoted && !angle && !depth, !quoted && !depth, quoted);
    if (!quoted && !depth && c === '>') angle = false;
  }
  return !quoted && !depth;
}
// splitList(text) -> the entries, split at commas and semicolons that aren't inside quotes, <angles> or (comments)
function splitList(text) {
  const out = []; let at = '';
  walk(String(text), (c, plain) => { if (plain && (c === ',' || c === ';')) { out.push(at); at = ''; } else at += c; });
  out.push(at); return out.map((s) => s.trim()).filter(Boolean);
}
// addressOf(entry) -> the bare address, or null when there's none a server could be given
function addressOf(entry) {
  let bare = '', inner = null, closed = false, wrong = false, named = false;
  const whole = walk(String(entry), (c, plain, open, quote) => {
    if (quote) { if (inner !== null) wrong = true; named = true; return; }          // quotes are for a name, and a name comes first
    if (open && c === '<') { if (inner !== null) wrong = true; inner = ''; return; }
    if (open && c === '>') { if (inner === null || closed) wrong = true; closed = true; return; }
    if (closed) { if (open && c.trim()) wrong = true; return; }
    if (inner !== null) { if (open) inner += c; } else if (plain) bare += c;
  });
  if (wrong || !whole || (inner !== null && !closed)) return null;                  // half an angle pair, a quote or a comment isn't read as anybody
  if (inner === null && named) return null;                                        // `"x"boss@b.example` is somebody else's address, not boss's
  const a = (inner !== null ? inner : bare).trim(); return ADDRESS.test(a) ? a : null;
}
// envelope(...lines) -> {to, bad}: each address once, in order, and every entry that had none
function envelope(...lines) {
  const to = [], bad = []; for (const entry of lines.flatMap(splitList)) { const a = addressOf(entry); if (!a) bad.push(entry); else if (!to.includes(a)) to.push(a); }
  return { to, bad };
}
// senderOf(line) -> the one address a From line names, in small letters; '' when it names nobody or more than one
function senderOf(line) { const entries = splitList(line); return entries.length === 1 ? (addressOf(entries[0]) || '').toLowerCase() : ''; }
// at(case) -> {ok, to, bad, senders}: senders has one for each line, read as a From line
function at(c) {
  if (c === null || typeof c !== 'object' || !Array.isArray(c.lines)) return no('case');
  if (c.lines.some((l) => typeof l !== 'string')) return no('line'); if (c.lines.reduce((n, l) => n + l.length, 0) > MOST) return no('too-long');
  return Object.assign({ ok: true }, envelope(...c.lines), { senders: c.lines.map(senderOf) });
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, splitList, addressOf, envelope, senderOf, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['address-line'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
