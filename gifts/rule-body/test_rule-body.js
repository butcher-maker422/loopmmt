#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_rule-body.js — the battery: a board's decision on an application by a door of criteria; each of the six criterion
// kinds passing, failing and can't-telling with its numbers and reasons (history exact from the log, a share counted
// exactly, a threshold, a named stand-in against the neighbours' median, a fact, a reach); the decision's fold (the
// verdict-fold block: fail over can't tell over pass); Maine's two doors and the plan's six-lots example; every refusal
// of the ordinance, the application and the reading by law and place; the readers' promises; and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const R = require(path.join(__dirname, 'rule-body.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e) + '\n'); }
}
const refused = (r, law, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.law, r.at], [law, at]); };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r; };
const why = (f) => f.why.map((w) => w.reason + (w.what === null ? '' : ':' + w.what));
// Maine's undue-hardship door (30-A §4353(4)) with pencil numbers, and the practical-difficulty door (§4353(4-C))
const A = { id: 'a-return', kind: 'threshold', measure: 'return-without', op: '<', value: 100 };
const B = { id: 'b-unique', kind: 'share', share: [1, 2] };
const C = { id: 'c-character', kind: 'stand-in', measure: 'cover-pct', band: 10 };
const D = { id: 'd-not-self-created', kind: 'history' };
const REACH = { id: 'reach', kind: 'reach', measures: ['area', 'coverage', 'frontage', 'setback'] };
const SHORE = { id: 'outside-shoreland', kind: 'fact', fact: 'in-shoreland', expect: false };
const ALT = { id: 'no-alternative', kind: 'fact', fact: 'feasible-alternative', expect: false };
const ORD = (doors, o) => Object.assign({ v: 1, id: 'cumberland-zba', body: 'board-of-appeals', doors: doors || { hardship: [A, B, C, D] } }, o || {});
const APP = (o) => Object.assign({ door: 'hardship', waives: 'lots' }, o || {});
const GOOD = {
  measures: { 'return-without': 60, 'cover-pct': 22 },
  neighbours: { 'cover-pct': [18, 20, 25, 30] },
  district: { lots: 40, binding: 3 },
  history: { complete: true, acts: [{ by: 'town', measures: ['lots'] }, { by: 'applicant', measures: ['cover-pct'] }] },
  facts: { 'in-shoreland': false, 'feasible-alternative': false },
};
const RD = (o) => Object.assign({}, GOOD, o || {});
const F = (r, id) => ok(r).findings.find((f) => f.criterion === id);

// ---- the plan's example: six lots where the zone allows five ----
t('a variance granted: all four hardship criteria pass, each with its numbers', () => {
  const r = ok(R.decide(ORD(), APP(), RD()));
  assert.deepStrictEqual([r.verdict, r.criteria, r.door, r.waives, r.ordinance, r.body], ['pass', 4, 'hardship', 'lots', 'cumberland-zba', 'board-of-appeals']);
  assert.deepStrictEqual(r.findings.map((f) => f.verdict), ['pass', 'pass', 'pass', 'pass']);
});
t('one failed criterion denies, and the finding says which and by how much', () => {
  const r = ok(R.decide(ORD(), APP(), RD({ district: { lots: 40, binding: 31 } })));
  assert.strictEqual(r.verdict, 'fail');
  const f = F(r, 'b-unique');
  assert.deepStrictEqual([f.verdict, f.have, f.need, f.share], ['fail', 31, 40, [1, 2]]);
});

// ---- history: D, not self-created, exact ----
t('history fails on any act by the applicant or a prior owner that touched the waived measure, and counts them', () => {
  for (const by of ['applicant', 'prior-owner']) {
    const f = F(R.decide(ORD(), APP(), RD({ history: { complete: true, acts: [{ by, measures: ['frontage', 'lots'] }] } })), 'd-not-self-created');
    assert.deepStrictEqual([f.verdict, f.have, f.need], ['fail', 1, 0]);
  }
});
t('history: the town and the world never create a hardship; an act on another measure does not count', () => {
  const f = F(R.decide(ORD(), APP(), RD({ history: { complete: true, acts: [{ by: 'town', measures: ['lots'] }, { by: 'world', measures: ['lots'] }, { by: 'applicant', measures: ['area'] }] } })), 'd-not-self-created');
  assert.deepStrictEqual([f.verdict, f.have], ['pass', 0]);
});
t('history: an incomplete log cannot pass, but a self-created act already found still fails', () => {
  const f = F(R.decide(ORD(), APP(), RD({ history: { complete: false, acts: [] } })), 'd-not-self-created');
  assert.deepStrictEqual([f.verdict, why(f)], ['cant-tell', ['history:incomplete']]);
  const g = F(R.decide(ORD(), APP(), RD({ history: { complete: false, acts: [{ by: 'prior-owner', measures: ['lots'] }] } })), 'd-not-self-created');
  assert.deepStrictEqual([g.verdict, g.why], ['fail', []]);
});
t('history absent is can\'t tell fact', () => {
  const r = RD(); delete r.history;
  assert.deepStrictEqual(why(F(R.decide(ORD(), APP(), r), 'd-not-self-created')), ['fact:history']);
});

// ---- share: B, unique, exact ----
t('share: binding · d < n · lots passes, equality fails (a half is most)', () => {
  assert.strictEqual(F(R.decide(ORD(), APP(), RD({ district: { lots: 40, binding: 19 } })), 'b-unique').verdict, 'pass');
  assert.strictEqual(F(R.decide(ORD(), APP(), RD({ district: { lots: 40, binding: 20 } })), 'b-unique').verdict, 'fail');
  assert.strictEqual(F(R.decide(ORD({ hardship: [Object.assign({}, B, { share: [2, 3] })] }), APP(), RD({ district: { lots: 3, binding: 1 } })), 'b-unique').verdict, 'pass');
  assert.strictEqual(F(R.decide(ORD({ hardship: [Object.assign({}, B, { share: [2, 3] })] }), APP(), RD({ district: { lots: 3, binding: 2 } })), 'b-unique').verdict, 'fail');
});
t('share: a district of no lots can\'t tell (P-080); no district is fact', () => {
  assert.deepStrictEqual(why(F(R.decide(ORD(), APP(), RD({ district: { lots: 0, binding: 0 } })), 'b-unique')), ['empty:district']);
  const r = RD(); delete r.district;
  assert.deepStrictEqual(why(F(R.decide(ORD(), APP(), r), 'b-unique')), ['fact:district']);
});

// ---- threshold: A, a declared model ----
t('threshold applies its operator to the reading\'s measure, all five', () => {
  const at = (op, value, have) => F(R.decide(ORD({ hardship: [{ id: 'a', kind: 'threshold', measure: 'm', op, value }] }), APP(), { measures: { m: have } }), 'a');
  assert.deepStrictEqual([at('<', 5, 4).verdict, at('<', 5, 5).verdict], ['pass', 'fail']);
  assert.deepStrictEqual([at('<=', 5, 5).verdict, at('<=', 5, 6).verdict], ['pass', 'fail']);
  assert.deepStrictEqual([at('=', 5, 5).verdict, at('=', 5, 4).verdict], ['pass', 'fail']);
  assert.deepStrictEqual([at('>=', 5, 5).verdict, at('>=', 5, 4).verdict], ['pass', 'fail']);
  assert.deepStrictEqual([at('>', 5, 6).verdict, at('>', 5, 5).verdict], ['pass', 'fail']);
  const f = at('<', -3, -4);
  assert.deepStrictEqual([f.have, f.need, f.op], [-4, -3, '<']);
});
t('threshold with its measure absent is can\'t tell fact naming the measure', () => {
  assert.deepStrictEqual(why(F(R.decide(ORD(), APP(), RD({ measures: { 'cover-pct': 22 } })), 'a-return')), ['fact:return-without']);
});

// ---- stand-in: C, named ----
t('stand-in: within the band of the neighbours\' median, exactly, and always named a stand-in', () => {
  const f = F(R.decide(ORD(), APP(), RD()), 'c-character');
  assert.deepStrictEqual([f.verdict, f.have, f.need, f.band, f.stand_in], ['pass', 22, 22.5, 10, true]);
  assert.strictEqual(F(R.decide(ORD(), APP(), RD({ measures: { 'return-without': 60, 'cover-pct': 32 } })), 'c-character').verdict, 'pass');
  const g = F(R.decide(ORD(), APP(), RD({ measures: { 'return-without': 60, 'cover-pct': 33 } })), 'c-character');
  assert.deepStrictEqual([g.verdict, g.stand_in], ['fail', true]);
});
t('stand-in: an odd count takes the middle value; the median is read in numeric order', () => {
  const f = F(R.decide(ORD(), APP(), RD({ neighbours: { 'cover-pct': [100, 9, 30] } })), 'c-character');
  assert.deepStrictEqual([f.need, f.verdict], [30, 'pass']);
});
t('stand-in: no neighbours can\'t tell empty; no lot measure or no neighbour list is fact', () => {
  assert.deepStrictEqual(why(F(R.decide(ORD(), APP(), RD({ neighbours: { 'cover-pct': [] } })), 'c-character')), ['empty:neighbours']);
  assert.deepStrictEqual(why(F(R.decide(ORD(), APP(), RD({ neighbours: {} })), 'c-character')), ['fact:neighbours']);
  assert.deepStrictEqual(why(F(R.decide(ORD(), APP(), RD({ measures: { 'return-without': 60 } })), 'c-character')), ['fact:cover-pct']);
});

// ---- fact and reach: the practical-difficulty door ----
t('the practical-difficulty door: reach, shoreland and a feasible alternative', () => {
  const ord = ORD({ hardship: [A, B, C, D], practical: [REACH, B, C, D, SHORE, ALT] });
  assert.strictEqual(ok(R.decide(ord, APP({ door: 'practical', waives: 'frontage' }), RD())).verdict, 'pass');
  const r = ok(R.decide(ord, APP({ door: 'practical', waives: 'lots' }), RD()));
  assert.deepStrictEqual([r.verdict, F(r, 'reach').have, F(r, 'reach').need], ['fail', 'lots', ['area', 'coverage', 'frontage', 'setback']]);
  const s = ok(R.decide(ord, APP({ door: 'practical', waives: 'setback' }), RD({ facts: { 'in-shoreland': true, 'feasible-alternative': false } })));
  assert.deepStrictEqual([s.verdict, F(s, 'outside-shoreland').verdict], ['fail', 'fail']);
  const u = ok(R.decide(ord, APP({ door: 'practical', waives: 'setback' }), RD({ facts: {} })));
  assert.deepStrictEqual([u.verdict, why(F(u, 'no-alternative'))], ['cant-tell', ['fact:feasible-alternative']]);
});
t('a town without the second door refuses an application to it', () => {
  refused(R.decide(ORD(), APP({ door: 'practical' }), RD()), 'door', 'practical');
});

// ---- the fold (the verdict-fold block) ----
t('the decision is fail over can\'t tell over pass, in any criterion order', () => {
  const bad = RD({ district: { lots: 40, binding: 31 }, facts: {} });
  delete bad.history;
  const doors = [[A, B, C, D], [D, C, B, A]];
  for (const d of doors) assert.strictEqual(ok(R.decide(ORD({ hardship: d }), APP(), bad)).verdict, 'fail');
  const unsure = RD(); delete unsure.history;
  assert.strictEqual(ok(R.decide(ORD(), APP(), unsure)).verdict, 'cant-tell');
});
t('a can\'t-tell finding carries reasons and no verdict word but cant-tell; a pass or fail carries none', () => {
  const r = RD(); delete r.measures;
  for (const f of ok(R.decide(ORD(), APP(), r)).findings) assert.strictEqual(f.why.length > 0, f.verdict === 'cant-tell', f.criterion);
});

// ---- refusals: the ordinance ----
t('the ordinance is refused by law and place, in order', () => {
  refused(R.decide(null, APP(), RD()), 'ordinance-shape', null);
  refused(R.decide(Object.assign(ORD(), { x: 1 }), APP(), RD()), 'ordinance-shape', null);
  refused(R.decide(ORD(null, { v: 2 }), APP(), RD()), 'version', null);
  refused(R.decide(ORD(null, { id: 'ZBA' }), APP(), RD()), 'id', null);
  refused(R.decide(ORD(null, { body: '' }), APP(), RD()), 'body', null);
  refused(R.decide(ORD({}), APP(), RD()), 'doors', null);
  refused(R.decide(ORD({ Bad: [D] }), APP(), RD()), 'doors', 'Bad');
  const nine = {}; for (let i = 0; i < 9; i++) nine['d' + i] = [D];
  refused(R.decide(ORD(nine), APP(), RD()), 'doors', null);
  refused(R.decide(ORD({ hardship: [] }), APP(), RD()), 'door-criteria', 'hardship');
});
t('each criterion: shape, id, repeat, kind, then its own fields, at door.index', () => {
  refused(R.decide(ORD({ hardship: [D, 5] }), APP(), RD()), 'criterion-shape', 'hardship.1');
  refused(R.decide(ORD({ hardship: [Object.assign({}, D, { id: 'D!' })] }), APP(), RD()), 'criterion-id', 'hardship.0');
  refused(R.decide(ORD({ hardship: [D, D] }), APP(), RD()), 'criterion-id-repeat', 'hardship.1');
  refused(R.decide(ORD({ hardship: [Object.assign({}, D, { kind: 'vibe' })] }), APP(), RD()), 'criterion-kind', 'hardship.0');
  refused(R.decide(ORD({ hardship: [Object.assign({}, D, { measure: 'x' })] }), APP(), RD()), 'criterion-shape', 'hardship.0');
  refused(R.decide(ORD({ hardship: [Object.assign({}, B, { share: [3, 2] })] }), APP(), RD()), 'criterion-field', 'hardship.0.share');
  refused(R.decide(ORD({ hardship: [Object.assign({}, B, { share: [0, 0] })] }), APP(), RD()), 'criterion-field', 'hardship.0.share');
  refused(R.decide(ORD({ hardship: [Object.assign({}, A, { op: '!=' })] }), APP(), RD()), 'criterion-field', 'hardship.0.op');
  refused(R.decide(ORD({ hardship: [Object.assign({}, A, { value: 2 ** 51 })] }), APP(), RD()), 'criterion-field', 'hardship.0.value');
  refused(R.decide(ORD({ hardship: [Object.assign({}, A, { measure: 'Return' })] }), APP(), RD()), 'criterion-field', 'hardship.0.measure');
  refused(R.decide(ORD({ hardship: [Object.assign({}, C, { band: -1 })] }), APP(), RD()), 'criterion-field', 'hardship.0.band');
  refused(R.decide(ORD({ hardship: [Object.assign({}, SHORE, { expect: 'no' })] }), APP(), RD()), 'criterion-field', 'hardship.0.expect');
  refused(R.decide(ORD({ hardship: [Object.assign({}, REACH, { measures: [] })] }), APP(), RD()), 'criterion-field', 'hardship.0.measures');
});

// ---- refusals: the application and the reading ----
t('the application: exactly {door, waives}, named; judged after the ordinance', () => {
  refused(R.decide(ORD(), { door: 'hardship' }, RD()), 'application-shape', null);
  refused(R.decide(ORD(), APP({ waives: 'Lots' }), RD()), 'waives', null);
  refused(R.decide(ORD(null, { v: 3 }), null, null), 'version', null);
});
t('the reading: known fields only, each refused at its own law', () => {
  refused(R.decide(ORD(), APP(), null), 'reading-shape', null);
  refused(R.decide(ORD(), APP(), { heights: [] }), 'reading-shape', null);
  refused(R.decide(ORD(), APP(), { measures: { m: 2 ** 51 } }), 'measures', null);
  refused(R.decide(ORD(), APP(), { measures: { m: 1.5 } }), 'measures', null);
  refused(R.decide(ORD(), APP(), { neighbours: { m: [1, 'x'] } }), 'neighbours', null);
  refused(R.decide(ORD(), APP(), { district: { lots: 3, binding: 4 } }), 'district', null);
  refused(R.decide(ORD(), APP(), { district: { lots: 3 } }), 'district', null);
  refused(R.decide(ORD(), APP(), { history: { complete: 'yes', acts: [] } }), 'history', null);
  refused(R.decide(ORD(), APP(), { history: { complete: true, acts: [{ by: 'mayor', measures: [] }] } }), 'history', null);
  refused(R.decide(ORD(), APP(), { facts: { f: 1 } }), 'facts', null);
});

// ---- the readers' promises, the api, the CLI ----
t('a getter is no value: refused at its place, and the getter never runs', () => {
  let ran = 0;
  const rd = {}; Object.defineProperty(rd, 'facts', { enumerable: true, get() { ran++; return {}; } });
  refused(R.decide(ORD(), APP(), rd), 'facts', null);
  assert.strictEqual(ran, 0);
});
t('a throwing Proxy is refused at its place, never thrown', () => {
  refused(R.decide(ORD(), new Proxy({}, { ownKeys() { throw new Error('x'); } }), RD()), 'application-shape', null);
});
t('the api is frozen and carries the words, the kinds and the actors', () => {
  assert.ok(Object.isFrozen(R));
  assert.deepStrictEqual(R.VERDICTS, ['pass', 'fail', 'cant-tell']);
  assert.deepStrictEqual(R.KINDS, ['fact', 'history', 'reach', 'share', 'stand-in', 'threshold']);
  assert.deepStrictEqual(R.ACTORS, ['applicant', 'prior-owner', 'town', 'world']);
  assert.strictEqual(R.canonical({ a: Infinity }), null);
});
t('the CLI decides a case file, refuses with exit 3 and one JSON line, and prints usage with exit 2', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-'));
  const run = (a) => spawnSync(process.execPath, [path.join(__dirname, 'rule-body.js')].concat(a), { encoding: 'utf8' });
  const good = path.join(dir, 'g.json'), bad = path.join(dir, 'b.json');
  fs.writeFileSync(good, JSON.stringify({ ordinance: ORD(), application: APP(), reading: RD() }));
  fs.writeFileSync(bad, JSON.stringify({ ordinance: ORD(null, { v: 9 }), application: APP(), reading: RD() }));
  let r = run(['decide', good]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(JSON.parse(r.stdout).verdict, 'pass');
  r = run(['decide', bad]);
  assert.strictEqual(r.status, 3);
  assert.deepStrictEqual(JSON.parse(r.stderr.trim()), { ok: false, law: 'version', at: null });
  fs.writeFileSync(bad, '[');
  assert.strictEqual(run(['decide', bad]).status, 3);
  assert.strictEqual(run([]).status, 2);
  assert.strictEqual(run(['decide']).status, 2);
  r = run(['--help']);
  assert.ok(r.status === 0 && r.stdout.includes(R.EDGE));
  fs.rmSync(dir, { recursive: true });
});
t('in a browser it attaches to window.ForestGifts', () => {
  const src = fs.readFileSync(path.join(__dirname, 'rule-body.js'), 'utf8').replace(/^#![^\n]*\n/, '');
  const win = {};
  new Function('window', 'module', 'require', src)(win, undefined, undefined);
  assert.strictEqual(typeof win.ForestGifts['rule-body'].decide, 'function');
});

process.stdout.write('test_rule-body: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
