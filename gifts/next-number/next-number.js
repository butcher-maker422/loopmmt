#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// next-number — the next number a person could find in a sudoku as it stands, and only the steps they'd need to find it.
//
//   node next-number.js at CASE.json   CASE {"board": 81 numbers in a string, 0 or . for an empty square, "ask": "next" | "grade"}
//
// EDGE: next-number knows five kinds of step, which is enough for most puzzles in a newspaper and not the cruel ones; it does NOT guess, and it does NOT know if a number you put in is wrong.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'next-number knows five kinds of step, which is enough for most puzzles in a newspaper and not the cruel ones; it does NOT guess, and it does NOT know if a number you put in is wrong.';
const HELP = 'next-number' + ' ' + VERSION + ' — the next number a person could find in a sudoku as it stands, and only the steps they\'d need to find it.' + '\n\n  node next-number.js at CASE.json\n\nCASE   ' + '{"board": 81 numbers in a string, 0 or . for an empty square, "ask": "next" | "grade"}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

  var ALL = 511, i, j;
  function count(m) { var n = 0; while (m) { m &= m - 1; n++; } return n; }
  function digits(m) { var a = []; for (var d = 1; d <= 9; d++) if (m & (1 << (d - 1))) a.push(d); return a; }
  function b(d) { return 1 << (d - 1); }
  var UNITS = [], UNITS_OF = [], PEERS = [];
  for (i = 0; i < 9; i++) { var row = []; for (j = 0; j < 9; j++) row.push(i * 9 + j); UNITS.push({ type: "row", n: i + 1, cells: row }); }
  for (i = 0; i < 9; i++) { var col = []; for (j = 0; j < 9; j++) col.push(j * 9 + i); UNITS.push({ type: "column", n: i + 1, cells: col }); }
  for (i = 0; i < 9; i++) { var box = []; for (j = 0; j < 9; j++) box.push((((i / 3) | 0) * 3 + ((j / 3) | 0)) * 9 + (i % 3) * 3 + j % 3); UNITS.push({ type: "box", n: i + 1, cells: box }); }
  for (i = 0; i < 81; i++) {
    UNITS_OF[i] = []; var seen = {}; PEERS[i] = [];
    for (j = 0; j < 27; j++) if (UNITS[j].cells.indexOf(i) >= 0) {
      UNITS_OF[i].push(j);
      for (var k = 0; k < 9; k++) { var c = UNITS[j].cells[k]; if (c !== i && !seen[c]) { seen[c] = 1; PEERS[i].push(c); } }
    }
  }
  var KINDS = [
    { key: "last-number", name: "Only number left", tier: 1 },
    { key: "only-place", name: "Only place for it", tier: 2 },
    { key: "locked", name: "Locked in a line", tier: 3 },
    { key: "pair", name: "A pair", tier: 4 },
    { key: "x-wing", name: "X-wing", tier: 5 }
  ];
  function unitName(u) { return u.type + " " + u.n; }
  function squareName(c) { return "row " + (((c / 9) | 0) + 1) + ", column " + (c % 9 + 1); }

  function candidates(board) {
    var cand = [];
    for (var c = 0; c < 81; c++) {
      var m = 0;
      if (!board[c]) { m = ALL; for (var p = 0; p < 20; p++) { var v = board[PEERS[c][p]]; if (v) m &= ~b(v); } }
      cand.push(m);
    }
    return cand;
  }
  function spots(unit, cand, d) { var a = []; for (var q = 0; q < 9; q++) if (cand[unit.cells[q]] & b(d)) a.push(unit.cells[q]); return a; }
  function outOf(cells, except, cand, ds) {
    var a = [];
    cells.slice().sort(function (x, y) { return x - y; }).forEach(function (c) {
      if (except.indexOf(c) < 0) ds.forEach(function (d) { if (cand[c] & b(d)) a.push([c, d]); });
    });
    return a;
  }

  function lastNumber(cand) {
    for (var c = 0; c < 81; c++) if (cand[c] && !(cand[c] & (cand[c] - 1))) return { kind: "last-number", cell: c, digit: digits(cand[c])[0], unit: UNITS_OF[c][2] };
    return null;
  }
  function onlyPlace(cand) {
    for (var u = 0; u < 27; u++) for (var d = 1; d <= 9; d++) {
      var s = spots(UNITS[u], cand, d);
      if (s.length === 1 && cand[s[0]] & (cand[s[0]] - 1)) return { kind: "only-place", cell: s[0], digit: d, unit: u };
    }
    return null;
  }
  function locked(cand) {
    var u, d, s, same = function (a, f) { return a.every(function (c) { return f(c) === f(a[0]); }); };
    var R = function (c) { return (c / 9) | 0; }, C = function (c) { return c % 9; }, B = function (c) { return UNITS_OF[c][2]; };
    for (u = 18; u < 27; u++) for (d = 1; d <= 9; d++) {
      s = spots(UNITS[u], cand, d); if (s.length < 2) continue;
      var lines = []; if (same(s, R)) lines.push(R(s[0])); if (same(s, C)) lines.push(9 + C(s[0]));
      for (var q = 0; q < lines.length; q++) {
        var out = outOf(UNITS[lines[q]].cells, UNITS[u].cells, cand, [d]);
        if (out.length) return { kind: "locked", digit: d, unit: u, into: lines[q], basis: s, out: out };
      }
    }
    for (u = 0; u < 18; u++) for (d = 1; d <= 9; d++) {
      s = spots(UNITS[u], cand, d); if (s.length < 2 || !same(s, B)) continue;
      var o = outOf(UNITS[B(s[0])].cells, UNITS[u].cells, cand, [d]);
      if (o.length) return { kind: "locked", digit: d, unit: u, into: B(s[0]), basis: s, out: o };
    }
    return null;
  }
  function pair(cand) {
    for (var u = 0; u < 27; u++) {
      var two = UNITS[u].cells.filter(function (c) { return count(cand[c]) === 2; }).sort(function (x, y) { return x - y; });
      for (var a = 0; a < two.length; a++) for (var e = a + 1; e < two.length; e++) if (cand[two[a]] === cand[two[e]]) {
        var ds = digits(cand[two[a]]), out = outOf(UNITS[u].cells, [two[a], two[e]], cand, ds);
        if (out.length) return { kind: "pair", digits: ds, unit: u, basis: [two[a], two[e]], out: out };
      }
    }
    return null;
  }
  function xWing(cand) {
    for (var way = 0; way < 2; way++) for (var d = 1; d <= 9; d++) {
      var at = [];
      for (var l = 0; l < 9; l++) { var s = spots(UNITS[way * 9 + l], cand, d); at.push(s.length === 2 ? s.map(function (c) { return way ? (c / 9) | 0 : c % 9; }).join() : null); }
      for (var x = 0; x < 9; x++) for (var y = x + 1; y < 9; y++) if (at[x] && at[x] === at[y]) {
        var cross = at[x].split(",").map(Number), cells = [], basis = [];
        cross.forEach(function (k) { for (var q = 0; q < 9; q++) { var c = way ? k * 9 + q : q * 9 + k; (q === x || q === y ? basis : cells).push(c); } });
        var out = outOf(cells, [], cand, [d]);
        if (out.length) return { kind: "x-wing", digit: d, unit: way * 9 + x, other: way * 9 + y, cross: cross.map(function (k) { return (way ? 0 : 9) + k; }), basis: basis.sort(function (p, q) { return p - q; }), out: out };
      }
    }
    return null;
  }
  var LADDER = [lastNumber, onlyPlace, locked, pair, xWing];
  function next(cand) { for (var r = 0; r < LADDER.length; r++) { var s = LADDER[r](cand); if (s) return s; } return null; }
  function take(step, cand) { step.out.forEach(function (o) { cand[o[0]] &= ~b(o[1]); }); }
  function put(board, cand, c, d) { board[c] = d; cand[c] = 0; PEERS[c].forEach(function (p) { cand[p] &= ~b(d); }); }
  function broken(board, cand) { for (var c = 0; c < 81; c++) if (!board[c] && !cand[c]) return true; return false; }

  /* Is this step still true of these candidates? Read from the rule itself, never from how the step was found. */
  function holds(s, cand) {
    var u = UNITS[s.unit];
    if (s.kind === "last-number") return cand[s.cell] === b(s.digit);
    if (s.kind === "only-place") { var a = spots(u, cand, s.digit); return a.length === 1 && a[0] === s.cell; }
    if (s.kind === "pair") return cand[s.basis[0]] === cand[s.basis[1]] && cand[s.basis[0]] === (b(s.digits[0]) | b(s.digits[1]));
    if (s.kind === "locked") { var l = spots(u, cand, s.digit); return l.length > 0 && l.every(function (c) { return UNITS[s.into].cells.indexOf(c) >= 0; }); }
    return [s.unit, s.other].every(function (n) { var x = spots(UNITS[n], cand, s.digit); return x.length > 0 && x.every(function (c) { return s.basis.indexOf(c) >= 0; }); });
  }
  function stands(path, start) {
    var cand = start.slice();
    for (var q = 0; q < path.length; q++) { if (!holds(path[q], cand)) return false; if (path[q].out) take(path[q], cand); }
    return true;
  }

  /* The next number a person could find, and only the steps it needs. status: step · stuck · broken · done */
  function teach(board) {
    var bd = board.slice(), start = candidates(bd), cand = start.slice(), path = [];
    if (bd.indexOf(0) < 0) return { status: "done", path: [] };
    if (broken(bd, cand)) return { status: "broken", path: [] };
    for (;;) {
      var s = next(cand); if (!s) return { status: "stuck", path: [] };
      path.push(s); if (!s.out) break;
      take(s, cand); if (broken(bd, cand)) return { status: "broken", path: [] };
    }
    for (var q = path.length - 2; q >= 0; q--) { var less = path.slice(0, q).concat(path.slice(q + 1)); if (stands(less, start)) path = less; }
    return { status: "step", path: path, cell: s.cell, digit: s.digit, kind: hardest(path) };
  }
  function tierOf(kind) { for (var q = 0; q < KINDS.length; q++) if (KINDS[q].key === kind) return KINDS[q].tier; return 0; }
  function hardest(path) { return path.reduce(function (m, s) { return tierOf(s.kind) > tierOf(m) ? s.kind : m; }, path[0].kind); }

  /* Walk a puzzle to the end. finished: whether these five kinds of step are enough. */
  function grade(puzzle) {
    var bd = puzzle.slice(), cand = candidates(bd), kinds = {}, walk = [], tier = 0, s;
    while (bd.indexOf(0) >= 0 && !broken(bd, cand) && (s = next(cand))) {
      kinds[s.kind] = (kinds[s.kind] || 0) + 1; walk.push(s); tier = Math.max(tier, tierOf(s.kind));
      if (s.out) take(s, cand); else put(bd, cand, s.cell, s.digit);
    }
    var fin = bd.indexOf(0) < 0;
    return { finished: fin, tier: tier, kinds: kinds, steps: walk.length, walk: walk, solution: fin ? bd : null };
  }

  /* A step in words, three at a time: where to look, what to look for, the answer. Each stage names the squares to light. */
  function list(cells) { return cells.map(squareName).join(" and "); }
  function tell(t) {
    var last = t.path[t.path.length - 1], u = UNITS[last.unit], first = t.path[0], out = [], name = KINDS[tierOf(t.kind) - 1].name;
    var answer = last.kind === "last-number"
      ? "It's a " + last.digit + ", in " + squareName(last.cell) + ". Every other number is ruled out for that square."
      : "It's a " + last.digit + ", in " + squareName(last.cell) + ". Nowhere else in " + unitName(u) + " can take one.";
    if (t.path.length === 1) {
      out.push(last.kind === "last-number"
        ? { name: name, say: "One square in " + unitName(u) + " has only one number left that fits it.", light: u.cells }
        : { name: name, say: "One of the missing numbers in " + unitName(u) + " has only one place to go.", light: u.cells });
      out.push(last.kind === "last-number"
        ? { name: name, say: "It's this square. Go through 1 to 9 and see what's left.", light: [last.cell] }
        : { name: name, say: "It's the " + last.digit + ". Find where it can go in " + unitName(u) + ".", light: u.cells });
    } else {
      var f = UNITS[first.unit];
      out.push({ name: name, say: "Nothing falls straight out here. Something has to be ruled out first. Start with " + unitName(f) + ".", light: f.cells });
      t.path.slice(0, -1).forEach(function (s) {
        var U = UNITS[s.unit], say;
        if (s.kind === "locked") say = "In " + unitName(U) + ", the " + s.digit + " has to be in " + unitName(UNITS[s.into]) + " too. So no other square in " + unitName(UNITS[s.into]) + " can be a " + s.digit + ".";
        else if (s.kind === "pair") say = "In " + unitName(U) + ", " + list(s.basis) + " can only be " + s.digits.join(" or ") + ". They use up both, so no other square there can be either one.";
        else say = "In " + unitName(U) + " and " + unitName(UNITS[s.other]) + ", the " + s.digit + " can only be in " + unitName(UNITS[s.cross[0]]) + " or " + unitName(UNITS[s.cross[1]]) + ". So nothing else in those two can be a " + s.digit + ".";
        out.push({ name: KINDS[tierOf(s.kind) - 1].name, say: say, light: s.basis });
      });
    }
    out.push({ name: name, say: answer, light: [last.cell], answer: true });
    return out;
  }

// at(case) -> {ok, status, square: [row, column] or null, digit, kind, steps, say} for 'next'; {ok, finished, tier, kinds, steps, solution} for 'grade'
function at(c) {
  if (c === null || typeof c !== 'object') return no('case'); if (typeof c.board !== 'string' || !/^[0-9.]{81}$/.test(c.board)) return no('board'); if (c.ask !== 'next' && c.ask !== 'grade') return no('ask');
  const board = [...c.board].map((x) => (x === '.' ? 0 : +x)); if (board.some((v, q) => v && PEERS[q].some((p) => board[p] === v))) return no('twice');      // the same number twice in a row, a column or a box
  if (c.ask === 'grade') { const g = grade(board); return { ok: true, finished: g.finished, tier: g.tier, kinds: g.kinds, steps: g.steps, solution: g.solution && g.solution.join('') }; }
  const s = teach(board); if (s.status !== 'step') return { ok: true, status: s.status, square: null, digit: null, kind: null, steps: 0, say: [] };
  return { ok: true, status: 'step', square: [((s.cell / 9) | 0) + 1, (s.cell % 9) + 1], digit: s.digit, kind: s.kind, steps: s.path.length, say: tell(s).map((x) => x.say) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, KINDS, teach, tell, grade, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['next-number'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
