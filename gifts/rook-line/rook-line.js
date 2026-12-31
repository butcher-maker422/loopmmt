#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/*
rook-line.js — the JavaScript twin of rook-line.py (v1): the cells a straight line passes through on a square grid,
stepping only along rows and columns.

Line for line the Python's walk: the line runs from the end that sorts first by (row, column); before each step it
compares (2i + 1) * columns with (2j + 1) * rows and steps across the boundary crossed first; a corner tie is dealt
round-robin, the first to the cell that sorts first. Held to the Python byte for byte by plumb/conform_js.py (the
corpus through both command lines and a seeded fuzz against the live Python).

THE JAVASCRIPT EDGE (where this twin and the Python part, on purpose)
    A cell's row and column must be safe whole numbers here (within -(2^53 - 1) .. 2^53 - 1); the Python takes any size.
    A cell outside that range is refused (exit 2), never rounded. Inside it every answer is the Python's: the walk's
    comparisons switch to BigInt when a line is long enough for (2i + 1) * n to pass 2^51.
    The command line's whole numbers are ASCII digits; the Python also reads other Unicode decimal digits.

USAGE (the Python's)
    rook-line.js R0 C0 R1 C1        the cells as one JSON line: [[r, c], ...]   (exit 0; 2 a malformed cell)
    rook-line.js -                  JSON lines on stdin, {"from": [r, c], "to": [r, c]}, one answer line each
    rook-line.js --selftest         the built-in battery (exit 0 and SELFTEST PASS n/n)
    In JavaScript: cells([r0, c0], [r1, c1]) -> [[r, c], ...];  count(a, b).

MIT License. No dependencies, no network, no randomness, no clock.
*/
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const PRINTED_EDGE = 'rook-line gives the cells of one straight line between two cell centres, stepping only along rows '
  + 'and columns; it does not draw curves, thick lines or anti-aliasing, and it does not join several lines into a path.';
const JS_EDGE = 'a cell\'s row and column must be safe whole numbers (|v| <= 2^53 - 1); the Python takes any size';
const BIG = 2 ** 25;   // below this on both axes, (2i + 1) * n stays under 2^51: plain numbers are exact

class CellError extends Error {}

function cell(p) {
  if (!Array.isArray(p) || p.length !== 2) throw new CellError('a cell is two whole numbers (row, column), not ' + show(p));
  if (!p.every((v) => typeof v === 'number' && Number.isInteger(v))) throw new CellError('a cell is two whole numbers (row, column), not ' + show(p));
  if (!p.every((v) => Number.isSafeInteger(v))) throw new CellError('a cell past the JavaScript edge (' + JS_EDGE + '): ' + show(p));
  return [p[0], p[1]];
}
function show(p) { try { return JSON.stringify(p); } catch (e) { return String(p); } }
const before = (p, q) => p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);

function walk(s, e, forceBig) {
  let r = s[0], c = s[1];
  const nr = Math.abs(e[0] - s[0]), nc = Math.abs(e[1] - s[1]), sr = e[0] > s[0] ? 1 : -1, sc = e[1] > s[1] ? 1 : -1;
  const big = !!forceBig || nr >= BIG || nc >= BIG, NR = big ? BigInt(nr) : 0n, NC = big ? BigInt(nc) : 0n;
  let i = 0, j = 0, turn = 0;
  const out = [[r, c]];
  while (i < nr || j < nc) {
    let step;
    if (i === nr) step = 'c';
    else if (j === nc) step = 'r';
    else {
      let cmp;
      if (big) { const a = (2n * BigInt(i) + 1n) * NC, b = (2n * BigInt(j) + 1n) * NR; cmp = a < b ? -1 : a > b ? 1 : 0; }
      else { const a = (2 * i + 1) * nc, b = (2 * j + 1) * nr; cmp = a < b ? -1 : a > b ? 1 : 0; }
      if (cmp < 0) step = 'r';
      else if (cmp > 0) step = 'c';
      else {
        const first = before([r + sr, c], [r, c + sc]) ? 'r' : 'c';
        step = turn === 0 ? first : (first === 'r' ? 'c' : 'r');
        turn ^= 1;
      }
    }
    if (step === 'r') { r += sr; i++; } else { c += sc; j++; }
    out.push([r, c]);
  }
  return out;
}

function cells(a, b) {
  a = cell(a); b = cell(b);
  return before(b, a) ? walk(b, a).reverse() : walk(a, b);
}
// the test seam: the same walk with its comparisons forced into BigInt, so plumb/conform_js.py can hold the long-line
// arithmetic to the Python on lines short enough to run (a line past 2^25 cells on an axis takes the BigInt path itself)
function _cellsBig(a, b) {
  a = cell(a); b = cell(b);
  return before(b, a) ? walk(b, a, true).reverse() : walk(a, b, true);
}
function count(a, b) {
  a = cell(a); b = cell(b);
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + 1;
}

// ---- the built-in battery (the Python's cases and laws) ---------------------------------------------------------
function selftest() {
  const cases = [
    [[[3, 4], [3, 4]], [[3, 4]]],
    [[[2, 1], [2, 4]], [[2, 1], [2, 2], [2, 3], [2, 4]]],
    [[[0, 0], [2, 2]], [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]]],
    [[[2, 2], [0, 0]], [[2, 2], [2, 1], [1, 1], [0, 1], [0, 0]]],
    [[[0, 0], [1, 4]], [[0, 0], [0, 1], [0, 2], [1, 2], [1, 3], [1, 4]]],
    [[[0, 0], [-2, 2]], [[0, 0], [0, 1], [-1, 1], [-2, 1], [-2, 2]]],
  ];
  let ok = 0;
  for (const [[a, b], want] of cases) {
    const got = cells(a, b);
    if (JSON.stringify(got) === JSON.stringify(want)) ok++; else process.stdout.write('FAIL ' + show(a) + ' -> ' + show(b) + ': ' + show(got) + ' != ' + show(want) + '\n');
  }
  let laws = 0, lawCases = 0;
  for (let r0 = -3; r0 < 4; r0++) for (let c0 = -3; c0 < 4; c0++) for (let r1 = -3; r1 < 4; r1++) for (let c1 = -3; c1 < 4; c1++) {
    lawCases++;
    const line = cells([r0, c0], [r1, c1]), back = cells([r1, c1], [r0, c0]).reverse();
    const good = line[0][0] === r0 && line[0][1] === c0 && line[line.length - 1][0] === r1 && line[line.length - 1][1] === c1
      && line.length === count([r0, c0], [r1, c1]) && line.every((p, k) => k === 0 || Math.abs(p[0] - line[k - 1][0]) + Math.abs(p[1] - line[k - 1][1]) === 1)
      && JSON.stringify(back) === JSON.stringify(line);
    if (good) laws++;
  }
  const total = cases.length + lawCases, pass = ok + laws;
  process.stdout.write((pass === total ? 'SELFTEST PASS ' : 'SELFTEST FAIL ') + pass + '/' + total + '\n');
  return pass === total ? 0 : 1;
}

// ---- the command line -----------------------------------------------------------------------------------------
// The JSON-lines reader keeps each number's spelling: a number written with a point or an exponent is not a whole
// number (Python's json reads 1.0 as a float, which a cell refuses), and an integer is read exactly (BigInt) before it
// is checked against the JavaScript edge, never rounded first.
const SPELLED = '\u0000n:';
function parseKeepingNumbers(text) {
  let out = '', i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1); i = j + 1;
    } else if (ch === '-' || (ch >= '0' && ch <= '9')) {
      const m = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(text.slice(i));
      if (!m) { out += ch; i++; continue; }
      out += JSON.stringify(SPELLED + m[0]); i += m[0].length;
    } else { out += ch; i++; }
  }
  return JSON.parse(out);
}
function wholeOf(v) {
  if (typeof v === 'string' && v.startsWith(SPELLED)) {
    const t = v.slice(SPELLED.length);
    if (/[.eE]/.test(t)) return { float: t };
    const b = BigInt(t);
    if (b > BigInt(Number.MAX_SAFE_INTEGER) || b < -BigInt(Number.MAX_SAFE_INTEGER)) return { edge: t };
    return Number(b);
  }
  return v;
}
function cellFromJson(p) {
  if (!Array.isArray(p)) return p;
  const q = p.map(wholeOf);
  if (q.some((v) => v && typeof v === 'object' && 'edge' in v)) throw new CellError('a cell past the JavaScript edge (' + JS_EDGE + '): ' + show(q.map((v) => (v && v.edge) || v)));
  if (q.some((v) => v && typeof v === 'object' && 'float' in v)) throw new CellError('a cell is two whole numbers (row, column), not ' + show(q.map((v) => (v && v.float) || v)));
  return q;
}
function shownBack(p) { return p.map((v) => (typeof v === 'string' && v.startsWith(SPELLED) ? Number(v.slice(SPELLED.length)) : v)); }
function intArg(s) {
  if (!/^-?[0-9]+$/.test(s)) throw new CellError(JSON.stringify(s) + ' is not a whole number');
  const b = BigInt(s);
  if (b > BigInt(Number.MAX_SAFE_INTEGER) || b < -BigInt(Number.MAX_SAFE_INTEGER)) throw new CellError(s + ' is past the JavaScript edge (' + JS_EDGE + ')');
  return Number(b);
}
const dump = (o) => JSON.stringify(o);

function main(argv) {
  try {
    if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h')) { process.stdout.write(HELP + '\n'); return 0; }
    if (argv.length === 1 && argv[0] === '--selftest') return selftest();
    if (argv.length === 1 && argv[0] === '-') {
      const lines = require('fs').readFileSync(0, 'utf8').split('\n');
      let n = 0;
      for (const line of lines) {
        n++;
        if (!line.trim()) continue;
        let src, dst;
        try {
          const req = parseKeepingNumbers(line);
          if (!req || typeof req !== 'object' || Array.isArray(req) || !('from' in req) || !('to' in req)) throw new Error('shape');
          src = req.from; dst = req.to;
        } catch (e) { throw new CellError('line ' + n + ': expected {"from": [r, c], "to": [r, c]}'); }
        const got = cells(cellFromJson(src), cellFromJson(dst));
        process.stdout.write(dump({ cells: got, from: shownBack(src), to: shownBack(dst) }) + '\n');
      }
      return 0;
    }
    if (argv.length === 4) {
      const [r0, c0, r1, c1] = argv.map(intArg);
      process.stdout.write(dump(cells([r0, c0], [r1, c1])) + '\n');
      return 0;
    }
    throw new CellError('usage: rook-line.js R0 C0 R1 C1 | - | --selftest | --help');
  } catch (e) {
    if (e instanceof CellError) { process.stderr.write('rook-line: ' + e.message + '\n'); return 2; }
    throw e;
  }
}
const HELP = 'rook-line.js — the JavaScript twin of rook-line.py: the cells of a four-connected straight line.\n'
  + '  rook-line.js R0 C0 R1 C1 | - | --selftest | --help\n  ' + PRINTED_EDGE + '\n  The JavaScript edge: ' + JS_EDGE + '.';

const api = { VERSION, PRINTED_EDGE, JS_EDGE, CellError, cells, count, selftest, _cellsBig };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['rook-line'] = api; }
// exitCode, never process.exit(): exit() ends node before a piped stdout drains (lattice D9)
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) process.exitCode = main(process.argv.slice(2));
})();
