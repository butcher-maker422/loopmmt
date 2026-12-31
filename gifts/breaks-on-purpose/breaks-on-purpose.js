#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// breaks-on-purpose — every small way to break one JavaScript program, one at a time.
//
//   node breaks-on-purpose.js FILE [--only edge,skip] [--lines 10-90] [--words]
//   node breaks-on-purpose.js at CASE.json   CASE {"program": its text, "only": [kinds], "lines": [first, last], "words": true to empty strings too}, all but the program optional
//
// EDGE: breaks-on-purpose writes the breaks down; it does NOT run your tests, and a break nobody notices may be one that changes nothing.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'breaks-on-purpose writes the breaks down; it does NOT run your tests, and a break nobody notices may be one that changes nothing.';
const HELP = 'breaks-on-purpose' + ' ' + VERSION + ' — every small way to break one JavaScript program, one at a time.' + '\n\n' + '  node breaks-on-purpose.js FILE [--only edge,skip] [--lines 10-90] [--words]~'.replace(/~/g, '\n') + '  node breaks-on-purpose.js at CASE.json\n\nCASE   ' + '{"program": its text, "only": [kinds], "lines": [first, last], "words": true to empty strings too}, all but the program optional' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

// ---- reading: the program as tokens {k, s, e, t}: the kind, where it starts and ends, its text. k is name, number, string, template, regex or mark
const MARKS = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**'];
const BEFORE_VALUE = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await', 'default', 'extends']);
const NAME = /[\p{ID_Start}$_#\\]/u, IN_NAME = /[\p{ID_Continue}$\u200c\u200d\\]/u, NUMBER = /^(0[xX][\da-fA-F_]+|0[oO][0-7_]+|0[bB][01_]+|(\d[\d_]*)?\.?[\d_]*([eE][+-]?[\d_]+)?)n?/;
function tokens(src) {
  const out = [], open = [], n = src.length; let i = 0;
  const add = (k, s) => out.push({ k, s, e: i, t: src.slice(s, i) }), bad = (what) => { throw new Error(what + ' at line ' + src.slice(0, i).split('\n').length); };
  const chars = (s) => { for (i = s + 1; ;) { if (i >= n) bad('a template that never ends'); if (src[i] === '\\') i += 2; else if (src[i] === '`') { i++; add('template', s); return; } else if (src[i] === '$' && src[i + 1] === '{') { i += 2; add('template', s); open.push({ t: '${' }); return; } else i++; } };
  // can a value have just ended here? If so a slash divides; if not it starts a regex
  const ended = () => {
    const p = out[out.length - 1]; if (!p) return false; if (p.k === 'name') return !BEFORE_VALUE.has(p.t) || (out.length > 1 && /^\??\.$/.test(out[out.length - 2].t)); if (p.k === 'template') return p.t.endsWith('`'); if (p.k !== 'mark') return true;
    if (p.t === ')') return !p.asks; if (p.t === '}') return !!p.value; return p.t === ']' || p.t === '++' || p.t === '--';
  };
  if (src.startsWith('#!')) i = src.indexOf('\n') < 0 ? n : src.indexOf('\n');
  while (i < n) {
    const c = src[i], s = i; if (/\s|\ufeff/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && !/[\n\r\u2028\u2029]/.test(src[i])) i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); if (i < 0) { i = s; bad('a comment that never ends'); } i += 2; continue; }
    if (c === '"' || c === "'") { i++; while (src[i] !== c) { if (i >= n || src[i] === '\n') bad('a string that never ends'); i += src[i] === '\\' ? (src[i + 1] === '\r' && src[i + 2] === '\n' ? 3 : 2) : 1; } i++; add('string', s); continue; }
    if (c === '`') { chars(s); continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) { i += NUMBER.exec(src.slice(i, i + 400))[0].length; add('number', s); continue; }
    const cp = String.fromCodePoint(src.codePointAt(i));
    if (NAME.test(cp)) { i += cp.length; while (i < n) { const q = String.fromCodePoint(src.codePointAt(i)); if (!IN_NAME.test(q) && !(q === '{' && src[i - 1] === 'u' && src[i - 2] === '\\')) break; if (q === '{') i = src.indexOf('}', i); i += q === '{' ? 1 : q.length; } add('name', s); continue; }
    if (c === '/' && !ended()) { i++; let set = false; while (set || src[i] !== '/') { if (i >= n || src[i] === '\n') bad('a regex that never ends'); if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; i++; } i++; while (i < n && IN_NAME.test(src[i])) i++; add('regex', s); continue; }
    if (c === '}' && open.length && open[open.length - 1].t === '${') { open.pop(); chars(s); continue; }
    let t = MARKS.find((m) => src.startsWith(m, i)) || c; if (t === '?.' && /[0-9]/.test(src[i + 2] || '')) t = '?'; if (!/[-+*/%=<>!&|^~?:;,.()[\]{}@]/.test(c)) bad('a mark nobody knows, ' + JSON.stringify(c));
    const before = out[out.length - 1], value = t === '{' && startsValue(out); i += t.length; add('mark', s); const me = out[out.length - 1];
    if (t === '(' || t === '[' || t === '{') open.push(Object.assign(me, { value, asks: t === '(' && !!before && (/^(if|while|for|with)$/.test(before.t) || (before.t === 'await' && out.length > 2 && out[out.length - 3].t === 'for')) }));
    if (t === ')' || t === ']' || t === '}') { const o = open.pop(); if (!o || '([{'.indexOf(o.t) !== ')]}'.indexOf(t)) bad('brackets that don\'t match'); me.asks = o.asks; me.value = o.value; me.pair = out.indexOf(o); o.pair = out.length - 1; }
  }
  if (open.length) bad('brackets that don\'t match'); return out;
}
// does the { about to be read start a value (an object, or a function used as one) or a block?
function startsValue(out) {
  const p = out[out.length - 1]; if (!p) return false; if (p.k === 'name') return BEFORE_VALUE.has(p.t) && p.t !== 'do' && p.t !== 'else'; if (p.k !== 'mark') return false;
  if (p.t === ')') { let q = p.pair - 1; if (q >= 0 && out[q].k === 'name' && out[q].t !== 'function') q--; if (q >= 0 && out[q].t === '*') q--; if (q < 0 || out[q].t !== 'function') return false; let b = out[q - 1]; if (b && b.t === 'async') b = out[q - 2]; return !!b && (b.k === 'mark' ? !/^[;{})]$/.test(b.t) : BEFORE_VALUE.has(b.t) && b.t !== 'do' && b.t !== 'else'); }
  return !/^(=>|;|\{|\}|:)$/.test(p.t);
}

// ---- does it still read as a program? The engine says, and nothing is run. A module is looked at with its imports and exports blanked out, letter for letter, since only a page or a loader may have those
const Plain = Function, Waits = Object.getPrototypeOf(async () => {}).constructor;
const reads = (text, mod) => { const t = mod ? mod(text) : text.replace(/^#!.*/, ''); for (const F of [Plain, Waits]) try { new F('exports', 'require', 'module', '__filename', '__dirname', t); return true; } catch (e) { if (!(e instanceof SyntaxError)) throw e; } return false; };
function asPlain(src) {
  const T = tokens(src), out = src.replace(/^#!.*/, (m) => ' '.repeat(m.length)).split(''), blank = (s, e, to) => { for (let i = s; i < e; i++) if (out[i] !== '\n') out[i] = (to || '')[i - s] || ' '; }; let deep = 0;
  for (let i = 0; i < T.length; i++) {
    const t = T[i], q = T[i + 1] || { t: '' }, p = T[i - 1] || { t: '' }; if (t.k === 'mark' && t.pair > i) deep++; else if (t.k === 'mark' && t.pair !== undefined) deep--; if (p.t === '.' || p.t === '?.') continue;
    if (t.t === 'import' && q.t === '.') { blank(t.s, T[i + 2].e, '({})'); i += 2; continue; }
    if (deep || (t.t !== 'import' && t.t !== 'export') || q.t === '(') continue; if (t.t === 'export' && q.t === 'default') { blank(t.s, q.e, 'void 0,'); i++; continue; } if (t.t === 'export' && q.t !== '{' && q.t !== '*') { blank(t.s, t.e); continue; }
    let j = i + 1; while (j < T.length && T[j].k !== 'string' && !(T[j].t === '}' && (!T[j + 1] || T[j + 1].t !== 'from'))) j++; if (j >= T.length) j = T.length - 1; blank(t.s, T[j].e, ';'); i = j;
  }
  return out.join('');
}

// ---- the breaks
const TRADE = {
  edge: { '<': '<=', '<=': '<', '>': '>=', '>=': '>' }, same: { '===': '!==', '!==': '===', '==': '!=', '!=': '==' }, logic: { '&&': '||', '||': '&&' },
  sum: { '+': '-', '-': '+', '*': '/', '/': '*', '%': '*', '++': '--', '--': '++', '+=': '-=', '-=': '+=' }, bits: { '&': '|', '|': '&', '<<': '>>', '>>': '<<', '>>>': '<<', '^': '|', '&=': '|=', '|=': '&=', '^=': '|=', '<<=': '>>=', '>>=': '<<=' },
};
const KINDS = ['edge', 'same', 'logic', 'sum', 'bits', 'not', 'number', 'flag', 'always', 'never', 'skip', 'empty', 'words'];
const NOT_PLAIN = /^(let|const|var|function|class|return|if|for|while|do|switch|case|default|break|continue|throw|try|catch|finally|else|import|export|async|with|debugger)$/;
const wordy = (t) => !!t && (t.k === 'string' || t.k === 'template'), endsValue = (t) => !!t && (t.k !== 'mark' ? !(t.k === 'name' && BEFORE_VALUE.has(t.t)) : /^(\)|\]|\}|\+\+|--)$/.test(t.t));
function all(toks) {
  const out = [], put = (kind, s, e, to) => out.push({ kind, s, e, to });
  toks.forEach((t, i) => {
    const p = toks[i - 1], q = toks[i + 1];
    if (t.k === 'mark') {
      for (const f of ['edge', 'same', 'logic', 'bits']) if (Object.hasOwn(TRADE[f], t.t)) put(f, t.s, t.e, TRADE[f][t.t]);
      if (Object.hasOwn(TRADE.sum, t.t) && !wordy(p) && !wordy(q) && (/^(\+\+|--|.=)$/.test(t.t) || endsValue(p))) put('sum', t.s, t.e, TRADE.sum[t.t]);
      if (t.t === '!') put('not', t.s, t.e, '');
      if (t.asks && t.t === '(') { const word = toks[i - 1].t, end = toks[t.pair]; if (word === 'if') put('always', t.e, end.s, 'true'); if (word === 'if' || word === 'while') put('never', t.e, end.s, 'false'); }      // a while that's always yes would never come back
    }
    if (t.k === 'number' && !(p && p.t === '.')) put('number', t.s, t.e, '(' + t.t + (t.t.endsWith('n') ? ' + 1n)' : ' + 1)'));
    if (t.k === 'name' && (t.t === 'true' || t.t === 'false') && !(p && /^\??\.$/.test(p.t))) put('flag', t.s, t.e, t.t === 'true' ? 'false' : 'true');
    if (t.k === 'string' && t.e - t.s > 2) put('words', t.s, t.e, t.t[0] + t.t[0]);
    // a plain statement starts after ; { } or the bracket of an if, and runs to its own ;
    const starts = !p || /^[;{}]$/.test(p.t) || (p.t === ')' && p.asks) || (p.k === 'name' && (p.t === 'else' || p.t === 'do')); if (!starts || !(t.k === 'name' || (t.k === 'mark' && /^(\(|\+\+|--)$/.test(t.t)))) return;
    let j = i, end = null; while (j < toks.length) { const x = toks[j]; if (x.k === 'mark') { if (x.t === ';') { end = x; break; } if (x.pair > j) { j = x.pair + 1; continue; } if (/^[)\]}]$/.test(x.t)) { end = { s: toks[j - 1].e }; break; } } j++; } if (!end) return;
    if (t.t === 'return') { if (j > i + 1) put('empty', t.e, end.s, ''); } else if (t.t === 'break' || t.t === 'continue' || !(t.k === 'name' && (NOT_PLAIN.test(t.t) || (q && q.t === ':')))) put('skip', t.s, end.s, '');
  });
  return out.sort((a, b) => a.s - b.s || a.e - b.e);
}
const SAYS = { not: () => 'a ! is gone', number: (a) => a + ' is one more', always: (a) => 'always: ' + a, never: (a) => 'never: ' + a, skip: (a) => 'left out: ' + a, empty: (a) => 'gives nothing back:' + a, words: (a) => 'empty: ' + a }, short = (t) => { const o = t.replace(/\s+/g, ' '); return o.length > 90 ? o.slice(0, 87) + '...' : o; };
// the place, with as much round it as makes it occur once. It always ends: the whole program occurs once in itself
function once(src, s, e) { for (let grow = 0; ; grow += 6) { const a = Math.max(0, s - grow), b = Math.min(src.length, e + grow), text = src.slice(a, b); if (text && src.indexOf(text) === a && src.indexOf(text, a + 1) < 0) return [a, b]; } }
// breaks(program, {only, lines: [first, last], words}) -> {faults: [{id, find, replace, why}, ...], dropped}. `find` is in the program exactly once; put `replace` there and it's broken that one way. dropped: how many no longer read as a program
function breaks(src, o) {
  o = o || {}; const toks = tokens(src), mod = reads(src) ? null : asPlain; if (mod && !reads(src, mod)) throw new Error('this doesn\'t read as a program');
  const bare = mod && mod(src), want = o.only || KINDS.filter((k) => k !== 'words' || o.words), faults = [], count = {}; let dropped = 0, line = 1, upTo = 0;
  for (const f of all(toks)) {
    while (upTo < f.s) if (src[upTo++] === '\n') line++; if (!want.includes(f.kind) || (o.lines && (line < o.lines[0] || line > o.lines[1]))) continue; if (bare && !/[^\s;]/.test(bare.slice(f.s, f.e))) continue;      // an import or an export list, which is left as it is
    if (!reads(src.slice(0, f.s) + f.to + src.slice(f.e), mod)) { dropped++; continue; }
    const [a, b] = once(src, f.s, f.e), k = f.kind + '-' + line, was = src.slice(f.s, f.e); count[k] = (count[k] || 0) + 1;
    faults.push({ id: k + '-' + count[k], find: src.slice(a, b), replace: src.slice(a, f.s) + f.to + src.slice(f.e, b), why: 'line ' + line + ', ' + short(SAYS[f.kind] ? SAYS[f.kind](was) : was + ' becomes ' + f.to) });
  }
  return { faults, dropped };
}
// at(case) -> {ok, faults, dropped}
function at(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return no('case'); if (c.only !== undefined && !(Array.isArray(c.only) && c.only.every((k) => KINDS.includes(k)))) return no('only'); if (c.lines !== undefined && !(Array.isArray(c.lines) && c.lines.length === 2 && c.lines.every(Number.isInteger))) return no('lines');
  if (typeof c.program !== 'string') return no('program'); try { return Object.assign({ ok: true }, breaks(c.program, c)); } catch (e) { return no('program'); }
}
function more(argv, out, err) {
  if (!argv.length || argv[0] === 'at' || argv[0].startsWith('--')) return null; const fs = require('fs'), c = {};
  for (let i = 1; i < argv.length; i++) { if (argv[i] === '--words') c.words = true; else if (argv[i] === '--only' && argv[i + 1]) c.only = argv[++i].split(','); else if (argv[i] === '--lines' && /^\d+-\d+$/.test(argv[i + 1] || '')) c.lines = argv[++i].split('-').map(Number); else { err(HELP); return 2; } }
  try { c.program = fs.readFileSync(argv[0], 'utf8'); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } out(JSON.stringify({ file: argv[0], dropped: got.dropped, faults: got.faults }, null, 1) + '\n'); return 0;
}
function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  const mine = more(argv, out, err); if (mine !== null) return mine;
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, breaks, tokens, KINDS, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['breaks-on-purpose'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
