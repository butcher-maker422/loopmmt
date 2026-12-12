#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_utility-sources.js — the battery: a source's siting rule by rule in the KP's four shapes, the exact integer
// setback (DERIVED-U1), can't-tell told by bracket (past the line, a fact, an opening, heights, ground, no water),
// unread kinds, every refusal of the table and the lot by name and place, the reader's promises, and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const U = require(path.join(__dirname, 'utility-sources.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e) + '\n'); }
}
const refused = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.reason, r.at], [reason, at]); };
const L = (o) => Object.assign({ v: 1, side: 80, lines: [], sources: [], buildings: [] }, o);
const SRC = { ch241: { amended: '2023-09-23', cite: '10-144 C.M.R. ch. 241, sec. 8, Table 8A' } };
const T = (rules) => ({ law_read: '2026-11-19', sources: SRC, rules });
const D = (id, kind, target, ft, when) => ({ id, kind, shape: 'distance', target, source: 'ch241', rows: [{ when: when || {}, ft }] });
const rect = (r0, c0, r1, c1) => { const o = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) o.push([r, c]); return o; };
const only = (r, j) => { assert.ok(r.ok, JSON.stringify(r)); return r.sources[j]; };
const F = (r, j, k) => only(r, j).findings[k || 0];
const WELL100 = T([D('septic-well', 'septic', 'well', 100)]);

// ---- the exact setback (S1, DERIVED-U1) ----
t('need(ft) is the KP table: ceil((0.3048 ft)^2) in whole cells squared', () => {
  const want = { 8: 6, 10: 10, 15: 21, 20: 38, 50: 233, 100: 930, 200: 3717, 300: 8362 };
  for (const [ft, T2] of Object.entries(want)) assert.strictEqual(U.need(+ft), T2, ft);
});
t('need(ft) is exact for every whole foot 1..2000 (BigInt ceiling)', () => {
  for (let ft = 1; ft <= 2000; ft++) {
    const n = BigInt(ft) * BigInt(ft) * 9290304n, q = n / 100000000n + (n % 100000000n ? 1n : 0n);
    assert.strictEqual(U.need(ft), Number(q), ft);
  }
});

// ---- distance between cell sets ----
t('a septic field 100 ft from a well: a 30-cell gap breaks (900 < 930), a 31-cell gap holds (961)', () => {
  let r = U.site(L({ sources: [[40, 40, 'wastewater', 'septic'], [40, 71, 'water', 'well']] }), WELL100);
  assert.deepStrictEqual(F(r, 0), { rule: 'septic-well', shape: 'distance', target: 'well', verdict: 'fail', need: [930, 930], nearest: 900, by: [1], why: [] });
  assert.strictEqual(only(r, 0).verdict, 'fail');
  r = U.site(L({ sources: [[40, 40, 'wastewater', 'septic'], [40, 72, 'water', 'well']] }), WELL100);
  assert.deepStrictEqual(F(r, 0), { rule: 'septic-well', shape: 'distance', target: 'well', verdict: 'pass', need: [930, 930], nearest: 961, by: [], why: [] });
});
t('the gap is nearest edge to nearest edge on both axes: dx^2 + dy^2', () => {
  // gaps 21 and 22: 441 + 484 = 925 < 930 breaks; 22 and 22: 968 holds
  let r = U.site(L({ sources: [[10, 10, 'wastewater', 'septic'], [32, 33, 'water', 'well']] }), WELL100);
  assert.deepStrictEqual([F(r, 0).nearest, F(r, 0).verdict], [925, 'fail']);
  r = U.site(L({ sources: [[10, 10, 'wastewater', 'septic'], [33, 33, 'water', 'well']] }), WELL100);
  // (10,10) sits 10 from the lot's edge: 100 < 930, so the rule reaches past the line
  assert.deepStrictEqual([F(r, 0).nearest, F(r, 0).verdict, F(r, 0).why], [968, 'cant-tell', ['past-line']]);
});
t('a target exactly at the setback holds: gap^2 = T is far enough (1 + 9 = 10 = need(10))', () => {
  const tab = T([D('septic-well', 'septic', 'well', 10), D('septic-opening', 'septic', 'opening', 10)]);
  const r = U.site(L({ sources: [[40, 40, 'wastewater', 'septic'], [42, 44, 'water', 'well']], buildings: [['h', [[38, 44]]]] }), tab);
  assert.deepStrictEqual([F(r, 0, 0).verdict, F(r, 0, 0).nearest, F(r, 0, 0).why], ['pass', 10, []]);
  assert.deepStrictEqual([F(r, 0, 1).verdict, F(r, 0, 1).nearest, F(r, 0, 1).why], ['pass', 10, []]);
});
t('a side exactly at the setback holds: 6 ft is need 4, two whole cells', () => {
  const tab = T([D('gen-line', 'generator', 'lot-line', 6)]);
  assert.strictEqual(U.need(6), 4);
  assert.deepStrictEqual(F(U.site(L({ sources: [[2, 40, 'power', 'generator']] }), tab), 0).verdict, 'pass');
  assert.deepStrictEqual(F(U.site(L({ sources: [[1, 40, 'power', 'generator']] }), tab), 0).by, ['r-min']);
});
t('touching cells have gap 0; an adjacent source is 0 away', () => {
  const r = U.site(L({ sources: [[40, 40, 'wastewater', 'septic'], [40, 41, 'water', 'well']] }), WELL100);
  assert.deepStrictEqual([F(r, 0).nearest, F(r, 0).by], [0, [1]]);
});
t('a building is a cell set: the nearest of its cells counts, and it is named by its input index', () => {
  const tab = T([D('septic-bldg', 'septic', 'building', 10)]);
  const r = U.site(L({ sources: [[40, 40, 'wastewater', 'septic']], buildings: [['shed', rect(10, 10, 12, 12)], ['house', rect(40, 43, 45, 50)]] }), tab);
  assert.deepStrictEqual(F(r, 0), { rule: 'septic-bldg', shape: 'distance', target: 'building', verdict: 'fail', need: [10, 10], nearest: 4, by: [1], why: [] });
});
t('every breaking target is named, sorted; the nearest is the least squared gap', () => {
  const r = U.site(L({ sources: [[40, 40, 'water', 'well'], [40, 45, 'wastewater', 'septic'], [42, 40, 'water', 'well'], [70, 70, 'water', 'well']] }), WELL100);
  assert.deepStrictEqual([F(r, 1).by, F(r, 1).nearest], [[0, 2], 16]);
});
t('a source never keeps clear of itself: a well-to-well rule finds the other well, not its own cell', () => {
  const tab = T([D('well-well', 'well', 'well', 10)]);
  const r = U.site(L({ sources: [[40, 40, 'water', 'well'], [40, 42, 'water', 'well']] }), tab);
  assert.deepStrictEqual([F(r, 0).by, F(r, 0).nearest, F(r, 1).by, F(r, 1).nearest], [[1], 1, [0], 1]);
  const lone = U.site(L({ sources: [[40, 40, 'water', 'well']] }), tab);
  assert.deepStrictEqual([F(lone, 0).verdict, F(lone, 0).nearest], ['pass', null]);
});
t('nearest skips its own cell in its own row, both ways', () => {
  const tab = T([D('well-well', 'well', 'well', 100)]);
  const r = U.site(L({ sources: [[40, 30, 'water', 'well'], [40, 40, 'water', 'well'], [40, 52, 'water', 'well']] }), tab);
  assert.deepStrictEqual([F(r, 1).nearest, F(r, 1).by], [81, [0, 2]]);
});
t('a line target names the caller\'s line indices that break', () => {
  const tab = T([D('septic-water-line', 'septic', 'line-water', 10)]);
  const lines = [[40, 43, 'water'], [40, 44, 'water'], [40, 45, 'water'], [41, 43, 'power']];
  const r = U.site(L({ lines, sources: [[40, 40, 'wastewater', 'septic']] }), tab);
  assert.deepStrictEqual([F(r, 0).by, F(r, 0).nearest, F(r, 0).verdict], [[0, 1], 4, 'fail']);
});
t('the lot line is the four sides, named r-min, c-min, r-max, c-max', () => {
  const tab = T([D('septic-line', 'septic', 'lot-line', 10)]);
  let r = U.site(L({ sources: [[3, 40, 'wastewater', 'septic']] }), tab);
  assert.deepStrictEqual([F(r, 0).by, F(r, 0).nearest, F(r, 0).why], [['r-min'], 9, []]);
  r = U.site(L({ sources: [[4, 76, 'wastewater', 'septic']] }), tab);
  assert.deepStrictEqual([F(r, 0).by, F(r, 0).nearest], [['c-max'], 9]);
  r = U.site(L({ side: 5, sources: [[2, 2, 'wastewater', 'septic']] }), tab);
  assert.deepStrictEqual(F(r, 0).by, ['r-min', 'c-min', 'r-max', 'c-max']);
  r = U.site(L({ sources: [[4, 4, 'wastewater', 'septic']] }), tab);
  assert.deepStrictEqual([F(r, 0).verdict, F(r, 0).nearest], ['pass', 16]);
});

// ---- can't tell, by bracket (S4) ----
t('past-line: a circle that reaches past the lot can\'t tell, even with no on-lot target', () => {
  const r = U.site(L({ sources: [[5, 40, 'wastewater', 'septic']] }), WELL100);
  assert.deepStrictEqual(F(r, 0), { rule: 'septic-well', shape: 'distance', target: 'well', verdict: 'cant-tell', need: [930, 930], nearest: null, by: [], why: ['past-line'] });
  assert.strictEqual(only(r, 0).verdict, 'cant-tell');
});
t('past-line is exact: the row above the lot is r cells away', () => {
  const tab = T([D('septic-well', 'septic', 'well', 10)]);
  assert.deepStrictEqual(F(U.site(L({ sources: [[3, 40, 'wastewater', 'septic']] }), tab), 0).why, ['past-line']);
  assert.deepStrictEqual(F(U.site(L({ sources: [[4, 40, 'wastewater', 'septic']] }), tab), 0).verdict, 'pass');
  assert.deepStrictEqual(F(U.site(L({ sources: [[40, 75, 'wastewater', 'septic']] }), tab), 0).verdict, 'pass');
  assert.deepStrictEqual(F(U.site(L({ sources: [[40, 76, 'wastewater', 'septic']] }), tab), 0).why, ['past-line']);
});
t('a breach on the lot outranks what lies past the line', () => {
  const r = U.site(L({ sources: [[5, 40, 'wastewater', 'septic'], [5, 45, 'water', 'well']] }), WELL100);
  assert.deepStrictEqual([F(r, 0).verdict, F(r, 0).by, F(r, 0).why], ['fail', [1], ['past-line']]);
});
t('fact: a basement or a slab — breaks under both, holds under both, can\'t tell between (20 ft / 15 ft)', () => {
  const tab = T([{ id: 'septic-bldg', kind: 'septic', shape: 'distance', target: 'building', source: 'ch241',
    rows: [{ when: { foundation: 'basement' }, ft: 20 }, { when: { foundation: 'slab' }, ft: 15 }] }]);
  const at = (gap) => U.site(L({ sources: [[40, 40, 'wastewater', 'septic']], buildings: [['house', [[40, 41 + gap]]]] }), tab);
  assert.deepStrictEqual([F(at(4), 0).verdict, F(at(4), 0).by, F(at(4), 0).need], ['fail', [0], [21, 38]]);   // 16 < 21
  assert.deepStrictEqual([F(at(5), 0).verdict, F(at(5), 0).by, F(at(5), 0).why], ['cant-tell', [], ['fact']]);   // 25
  assert.deepStrictEqual([F(at(6), 0).verdict, F(at(6), 0).why], ['cant-tell', ['fact']]);   // 36 < 38
  assert.deepStrictEqual([F(at(7), 0).verdict, F(at(7), 0).nearest], ['pass', 49]);
});
t('fact rows are read first match first, as a place pack reads them', () => {
  const tab = T([{ id: 'gen-bldg', kind: 'generator', shape: 'distance', target: 'building', source: 'ch241',
    rows: [{ when: { foundation: 'basement' }, ft: 20 }, { when: {}, ft: 5 }] }]);
  const r = U.site(L({ sources: [[40, 40, 'power', 'generator']], buildings: [['h', [[40, 45]]]] }), tab);
  assert.deepStrictEqual([F(r, 0).need, F(r, 0).verdict, F(r, 0).why], [[3, 38], 'cant-tell', ['fact']]);
});
t('opening: an opening stands on its building\'s walls, so near the building can\'t tell and never breaks', () => {
  const tab = T([D('gen-opening', 'generator', 'opening', 5)]);   // T = 3
  const at = (gap) => U.site(L({ sources: [[40, 40, 'power', 'generator']], buildings: [['house', rect(40, 41 + gap, 45, 50)]] }), tab);
  assert.deepStrictEqual([F(at(0), 0).verdict, F(at(0), 0).by, F(at(0), 0).why, F(at(0), 0).nearest], ['cant-tell', [], ['opening'], 0]);
  assert.deepStrictEqual([F(at(1), 0).verdict, F(at(1), 0).why], ['cant-tell', ['opening']]);
  assert.deepStrictEqual([F(at(2), 0).verdict, F(at(2), 0).nearest], ['pass', 4]);
  const on = U.site(L({ sources: [[42, 45, 'power', 'generator']], buildings: [['house', rect(40, 41, 45, 50)]] }), tab);
  assert.deepStrictEqual([F(on, 0).verdict, F(on, 0).why], ['cant-tell', ['opening']]);
});
t('no-water: a water body is never on a utility lot, so its rule can\'t tell', () => {
  const tab = T([D('septic-major', 'septic', 'water-body-major', 100), D('septic-minor', 'septic', 'water-body-minor', 50)]);
  const r = U.site(L({ side: 400, sources: [[200, 200, 'wastewater', 'septic']] }), tab);
  assert.deepStrictEqual([F(r, 0, 0).why, F(r, 0, 1).why, F(r, 0, 0).nearest], [['no-water'], ['no-water'], null]);
  const edge = U.site(L({ sources: [[2, 40, 'wastewater', 'septic']] }), tab);
  assert.deepStrictEqual(F(edge, 0, 0).why, ['no-water', 'past-line']);
});
t('a public well is never on the lot: it holds only where its circle stays home', () => {
  const tab = T([D('septic-public', 'septic', 'public-well', 300)]);   // T = 8362: 92 cells
  assert.deepStrictEqual(F(U.site(L({ side: 200, sources: [[100, 100, 'wastewater', 'septic']] }), tab), 0).verdict, 'pass');
  assert.deepStrictEqual(F(U.site(L({ side: 200, sources: [[91, 100, 'wastewater', 'septic']] }), tab), 0).why, ['past-line']);
});
t('heights and ground: a cone, a radius and a ground rule load and can\'t tell on a utility lot', () => {
  const tab = T([
    { id: 'dish-sky', kind: 'satellite-dish', shape: 'cone', target: null, source: 'ch241', rows: [{ when: {}, deg: 20 }] },
    { id: 'turbine-clear', kind: 'wind-turbine', shape: 'radius', target: null, source: 'ch241', rows: [{ when: {}, ft: 500, clear_ft: 30 }] },
    { id: 'septic-ledge', kind: 'septic', shape: 'ground', target: null, source: 'ch241', rows: [{ when: {}, not: 'ledge' }] },
  ]);
  const r = U.site(L({ sources: [[40, 40, 'communications', 'satellite-dish'], [41, 41, 'power', 'wind-turbine'], [42, 42, 'wastewater', 'septic']] }), tab);
  assert.deepStrictEqual(F(r, 0), { rule: 'dish-sky', shape: 'cone', target: null, verdict: 'cant-tell', need: null, nearest: null, by: [], why: ['heights'] });
  assert.deepStrictEqual(F(r, 1).why, ['heights']);
  assert.deepStrictEqual(F(r, 2), { rule: 'septic-ledge', shape: 'ground', target: null, verdict: 'cant-tell', need: null, nearest: null, by: [], why: ['ground'] });
});

// ---- the source's verdict ----
t('a kind with no rule is unread, and the grid\'s tie always is', () => {
  const r = U.site(L({ sources: [[0, 5, 'power', 'tie'], [40, 40, 'water', 'well']] }), WELL100);
  assert.deepStrictEqual(r.sources, [
    { at: [0, 5], service: 'power', kind: 'tie', verdict: 'unread', findings: [] },
    { at: [40, 40], service: 'water', kind: 'well', verdict: 'unread', findings: [] },
  ]);
});
t('a table with no rules reads every source unread, never holds', () => {
  const r = U.site(L({ sources: [[40, 40, 'wastewater', 'septic']] }), T([]));
  assert.deepStrictEqual(only(r, 0).verdict, 'unread');
});
t('a source breaks if any rule breaks, else can\'t tell if any can\'t, else holds; findings in the table\'s order', () => {
  const tab = T([D('a-line', 'septic', 'lot-line', 10), D('b-well', 'septic', 'well', 100), D('c-bldg', 'septic', 'building', 10)]);
  let r = U.site(L({ sources: [[40, 40, 'wastewater', 'septic']], buildings: [['h', [[40, 42]]]] }), tab);
  assert.deepStrictEqual(only(r, 0).findings.map((f) => [f.rule, f.verdict]), [['a-line', 'pass'], ['b-well', 'pass'], ['c-bldg', 'fail']]);
  assert.strictEqual(only(r, 0).verdict, 'fail');
  r = U.site(L({ sources: [[5, 40, 'wastewater', 'septic']] }), tab);
  assert.strictEqual(only(r, 0).verdict, 'cant-tell');
  r = U.site(L({ sources: [[40, 40, 'wastewater', 'septic']] }), tab);
  assert.strictEqual(only(r, 0).verdict, 'pass');
});
t('the answer carries the side, the table\'s law_read and one entry per source in the caller\'s order', () => {
  const r = U.site(L({ sources: [[40, 40, 'water', 'well'], [40, 45, 'wastewater', 'septic']] }), WELL100);
  assert.deepStrictEqual([r.side, r.law_read, r.sources.map((s) => s.at)], [80, '2026-11-19', [[40, 40], [40, 45]]]);
});
t('a stricter row never holds where a looser one breaks (need is monotone in feet)', () => {
  for (let ft = 1; ft < 2000; ft++) assert.ok(U.need(ft) <= U.need(ft + 1), ft);
  for (let gap = 0; gap < 40; gap++) {
    let broke = false;
    for (const ft of [5, 10, 50, 100, 150]) {
      const v = F(U.site(L({ side: 300, sources: [[150, 150, 'wastewater', 'septic'], [150, 151 + gap, 'water', 'well']] }), T([D('s', 'septic', 'well', ft)])), 0).verdict;
      if (broke) assert.strictEqual(v, 'fail', 'gap ' + gap + ' ft ' + ft);
      if (v === 'fail') broke = true;
    }
  }
});

// ---- refusals: the table first, then the lot ----
t('the table\'s laws, by name and path, in order', () => {
  const lot = L({});
  refused(U.site(lot, null), 'siting-bad', '');
  refused(U.site(lot, { law_read: '2026-11-19', sources: SRC }), 'siting-bad', '');
  refused(U.site(lot, Object.assign(T([]), { law_read: '2026-02-30' })), 'siting-law-read-bad', 'law_read');
  refused(U.site(lot, Object.assign(T([]), { sources: {} })), 'siting-sources-bad', 'sources');
  refused(U.site(lot, Object.assign(T([]), { sources: { X: SRC.ch241 } })), 'siting-source-bad', 'sources.X');
  refused(U.site(lot, Object.assign(T([]), { sources: { a: { amended: '2023-09-23', cite: 'tab\there' } } })), 'siting-source-bad', 'sources.a');
  refused(U.site(lot, Object.assign(T([]), { sources: { a: { amended: '2027-01-01', cite: 'later' } } })), 'siting-source-after-read', 'sources.a');
  refused(U.site(lot, Object.assign(T([]), { rules: {} })), 'siting-rules-bad', 'rules');
  refused(U.site(lot, T([Object.assign(D('a', 'septic', 'well', 1), { extra: 1 })])), 'siting-rule-bad', 'rules.0');
  refused(U.site(lot, T([D('A', 'septic', 'well', 1)])), 'siting-rule-id-bad', 'rules.0.id');
  refused(U.site(lot, T([D('a', 'septic', 'well', 1), D('a', 'well', 'septic', 1)])), 'siting-rule-twice', 'rules.1.id');
  refused(U.site(lot, T([D('a', 'tie', 'well', 1)])), 'siting-kind-bad', 'rules.0.kind');
  refused(U.site(lot, T([Object.assign(D('a', 'septic', 'well', 1), { shape: 'circle' })])), 'siting-shape-bad', 'rules.0.shape');
  refused(U.site(lot, T([D('a', 'septic', 'pond', 1)])), 'siting-target-bad', 'rules.0.target');
  refused(U.site(lot, T([{ id: 'a', kind: 'septic', shape: 'ground', target: 'well', source: 'ch241', rows: [{ when: {}, not: 'ledge' }] }])), 'siting-target-bad', 'rules.0.target');
  refused(U.site(lot, T([Object.assign(D('a', 'septic', 'well', 1), { source: 'ch999' })])), 'siting-source-unknown', 'rules.0.source');
  refused(U.site(lot, T([Object.assign(D('a', 'septic', 'well', 1), { rows: [] })])), 'siting-rows-bad', 'rules.0.rows');
  refused(U.site(lot, T([D('a', 'septic', 'well', 0)])), 'siting-row-bad', 'rules.0.rows.0.ft');
  refused(U.site(lot, T([D('a', 'septic', 'well', 2001)])), 'siting-row-bad', 'rules.0.rows.0.ft');
  refused(U.site(lot, T([D('a', 'septic', 'well', 1.5)])), 'siting-row-bad', 'rules.0.rows.0.ft');
  refused(U.site(lot, T([{ id: 'a', kind: 'septic', shape: 'distance', target: 'well', source: 'ch241', rows: [{ when: {}, deg: 20 }] }])), 'siting-row-bad', 'rules.0.rows.0');
  refused(U.site(lot, T([{ id: 'a', kind: 'satellite-dish', shape: 'cone', target: null, source: 'ch241', rows: [{ when: {}, deg: 90 }] }])), 'siting-row-bad', 'rules.0.rows.0.deg');
  refused(U.site(lot, T([{ id: 'a', kind: 'wind-turbine', shape: 'radius', target: null, source: 'ch241', rows: [{ when: {}, ft: 500, clear_ft: -1 }] }])), 'siting-row-bad', 'rules.0.rows.0.clear_ft');
  refused(U.site(lot, T([{ id: 'a', kind: 'septic', shape: 'ground', target: null, source: 'ch241', rows: [{ when: {}, not: 'sand' }] }])), 'siting-row-bad', 'rules.0.rows.0.not');
  refused(U.site(lot, T([D('a', 'septic', 'well', 10, { foundation: 'basement' })])), 'siting-fact-bad', 'rules.0.rows.0.when');
  refused(U.site(lot, T([D('a', 'septic', 'building', 10, { foundation: 'cellar' })])), 'siting-fact-bad', 'rules.0.rows.0.when');
  refused(U.site(lot, T([D('a', 'septic', 'building', 10, { soil: 'sand' })])), 'siting-fact-bad', 'rules.0.rows.0.when');
  refused(U.site(lot, T([D('a', 'septic', 'building', 10, { foundation: 'basement' })])), 'siting-incomplete', 'rules.0 foundation=slab');
  refused(U.site(lot, T([D('a', 'septic', 'well', 10), D('b', 'septic', 'well', 20)])), 'siting-duplicate', 'rules.1');
});
t('the table is judged before the lot, and the lot by service-lot\'s laws', () => {
  refused(U.site(L({ side: 0 }), null), 'siting-bad', '');
  refused(U.site(L({ side: 0 }), WELL100), 'side-bad', null);
  refused(U.site(L({ sources: [[40, 40, 'water', 'septic']] }), WELL100), 'source-kind', 0);
  refused(U.site(L({ buildings: [['h', [[1, 1], [1, 3]]]] }), WELL100), 'building-split', 0);
  refused(U.site(null, WELL100), 'lot-bad', null);
});
t('the work is bounded: 65,536 source-rule pairs are measured, 65,537 are refused', () => {
  const targets = U.SITING_TARGETS.filter((x) => x !== 'opening');   // 16 distinct targets, one rule each
  const rules = targets.map((tg, i) => D('r' + i, 'septic', tg, 1));
  rules.push(D('w', 'well', 'septic', 1));
  const sources = [];
  for (let i = 0; i < 4096; i++) sources.push([Math.floor(i / 90) + 2, (i % 90) + 2, 'wastewater', 'septic']);
  const ok = U.site(L({ side: 100, sources }), T(rules));   // 4,096 x 16 = 65,536
  assert.ok(ok.ok, JSON.stringify(ok).slice(0, 200));
  refused(U.site(L({ side: 100, sources: sources.concat([[90, 90, 'water', 'well']]) }), T(rules)), 'work-bound', null);   // + 1
});
// ---- the reader's promises and purity ----
t('the caller\'s code never runs: a getter in the table or the lot is no value', () => {
  let ran = 0;
  const tab = T([D('a', 'septic', 'well', 10)]);
  Object.defineProperty(tab.rules[0], 'kind', { get() { ran++; return 'septic'; }, enumerable: true });
  refused(U.site(L({}), tab), 'siting-kind-bad', 'rules.0.kind');
  const lot = L({});
  Object.defineProperty(lot, 'side', { get() { ran++; return 8; }, enumerable: true });
  refused(U.site(lot, WELL100), 'side-bad', null);
  assert.strictEqual(ran, 0);
  const sym = T([]); sym[Symbol('x')] = 1;
  refused(U.site(L({}), sym), 'siting-bad', '');
  const { proxy, revoke } = Proxy.revocable({}, {}); revoke();
  refused(U.site(L({}), proxy), 'siting-bad', '');
});
t('decimal spellings of whole numbers are whole numbers (8.0)', () => {
  const r = U.site(L({ side: 80.0, sources: [[40.0, 40, 'wastewater', 'septic']] }), T([D('a', 'septic', 'lot-line', 10.0)]));
  assert.strictEqual(F(r, 0).verdict, 'pass');
});
t('pure: the same input twice gives the same answer, and the input is not touched', () => {
  const lot = L({ sources: [[40, 40, 'wastewater', 'septic'], [40, 50, 'water', 'well']], buildings: [['h', rect(30, 30, 33, 33)]] });
  const tab = T([D('a', 'septic', 'well', 100), D('b', 'septic', 'building', 20)]);
  const before = JSON.stringify([lot, tab]);
  assert.strictEqual(U.canonical(U.site(lot, tab)), U.canonical(U.site(lot, tab)));
  assert.strictEqual(JSON.stringify([lot, tab]), before);
});
t('the siting kinds are service-lot\'s kinds less the tie (the block\'s claim, held where both are stamped)', () => {
  const all = [].concat(...U.SERVICES.map((s) => U.KINDS[s])).filter((k) => k !== 'tie');
  assert.deepStrictEqual(U.SITING_KINDS.slice().sort(), all.sort());
});
t('frozen exports, version and edge', () => {
  assert.ok(Object.isFrozen(U) && Object.isFrozen(U.SITING_SHAPES) && Object.isFrozen(U.SITING_TARGETS) && Object.isFrozen(U.SITING_KINDS));
  assert.strictEqual(U.VERSION, 'v1.1');
  assert.ok(U.EDGE.includes('does NOT'));
});
t('a 4,096-side lot with a long line and a big house answers', () => {
  const lines = []; for (let c = 0; c < 4096; c++) lines.push([2000, c, 'water']);
  const tab = T([D('a', 'septic', 'line-water', 300), D('b', 'septic', 'building', 300), D('c', 'septic', 'lot-line', 300)]);
  const r = U.site(L({ side: 4096, lines, sources: [[2050, 2050, 'wastewater', 'septic']], buildings: [['big', rect(1000, 1000, 1500, 1500)]] }), tab);
  assert.deepStrictEqual(F(r, 0).by.length, 157);   // row gap 49: 2401 + gx^2 < 8362 for gx <= 77, so |dc| <= 78
  assert.strictEqual(F(r, 0, 1).verdict, 'pass');
});

// ---- the CLI and the browser ----
t('the CLI: answered on stdout, refused with one JSON line on stderr, usage on no verb', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'utility-sources-'));
  const ft = path.join(dir, 'table.json'), fl = path.join(dir, 'lot.json');
  const lot = L({ sources: [[40, 40, 'wastewater', 'septic'], [40, 50, 'water', 'well']] });
  fs.writeFileSync(ft, JSON.stringify(WELL100)); fs.writeFileSync(fl, JSON.stringify(lot));
  const run = (args) => spawnSync(process.execPath, [path.join(__dirname, 'utility-sources.js'), ...args], { encoding: 'utf8' });
  let r = run(['site', ft, fl]);
  assert.deepStrictEqual([r.status, r.stdout], [0, U.canonical(U.site(lot, WELL100)) + '\n']);
  fs.writeFileSync(fl, JSON.stringify(L({ side: 0 })));
  r = run(['site', ft, fl]);
  assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).reason], [3, '', 'side-bad']);
  r = run(['site', path.join(dir, 'missing.json'), fl]);
  assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason, JSON.parse(r.stderr).at], [3, 'unreadable', 'table']);
  r = run(['site', ft, path.join(dir, 'missing.json')]);
  assert.deepStrictEqual([r.status, JSON.parse(r.stderr).at], [3, 'lot']);
  assert.strictEqual(run([]).status, 2);
  assert.strictEqual(run(['site', ft]).status, 2);
  r = run(['--help']);
  assert.ok(r.status === 0 && r.stdout.includes(U.EDGE));
  fs.rmSync(dir, { recursive: true });
});
t('in a browser it attaches to window.ForestGifts', () => {
  const src = fs.readFileSync(path.join(__dirname, 'utility-sources.js'), 'utf8').replace(/^#![^\n]*\n/, '');
  const win = {};
  new Function('window', 'module', 'require', src)(win, undefined, undefined);
  assert.strictEqual(typeof win.ForestGifts['utility-sources'].site, 'function');
});

process.stdout.write('test_utility-sources: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
