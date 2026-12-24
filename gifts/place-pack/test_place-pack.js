#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_place-pack — the place-pack gift's battery. Node's assert, child_process, fs, os, path and vm only.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const vm = require('vm');

const FILE = path.join(__dirname, 'place-pack.js');
const G = require(FILE);
const MAINE = JSON.parse(fs.readFileSync(path.join(__dirname, 'packs', 'maine-v1.json'), 'utf8'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; process.stdout.write(`FAIL ${name}: ${e.message}\n`); } }
const clone = (v) => JSON.parse(JSON.stringify(v));
const one = (v) => [{ when: {}, value: v }];

// A small pack built inline: one shore district by use and water, one inland district.
function tiny() {
  return {
    pack: 'tiny', version: 1, law_read: '2026-11-20', latitude_band: [4300, 4700],
    sources: { s1: { cite: 'Rule 1, sec. 2', amended: '2015-01-26' } },
    districts: {
      shore: { name: 'Shore', kind: 'shoreland', frontage_on: 'shore', source: 's1', rules: {
        lot_area_sqft: [{ when: { use: 'residential', water: 'tidal' }, value: 30000 },
          { when: { use: 'residential', water: 'nontidal' }, value: 40000 }, { when: {}, value: 60000 }],
        frontage_ft: [{ when: { use: 'residential' }, value: 200 }, { when: {}, value: 300 }],
        setback_ft: [{ when: { shore: 'gpa' }, value: 100 }, { when: { shore: 'other' }, value: 75 }],
        side_ft: one(10), rear_ft: one(20), height_ft: one(35), cover_pct: one(20) } },
      town: { name: 'Town', kind: 'inland', frontage_on: 'road', source: 's1', rules: {
        lot_area_sqft: one(20000), frontage_ft: one(100), setback_ft: one(25), side_ft: one(15), rear_ft: one(25), height_ft: one(null), cover_pct: one('unread') } },
    },
    board: { undue_hardship: ['A', 'B', 'C', 'D'], general_share: '1/2', practical_difficulty: false },
    words: { banner: 'A model, not the law.', board: 'board', 'cant-tell': "can't tell", conforms: 'conforms', cover: 'cover',
      district: 'district', fails: 'fails', frontage: 'frontage', height: 'height', 'lot-area': 'lot area', setback: 'setback',
      variance: 'variance' },
  };
}
const lawOf = (p) => { const r = G.load(p); assert.strictEqual(r.ok, false, 'expected a refusal'); return r.law; };
const mut = (fn) => { const p = tiny(); fn(p); return lawOf(p); };
const LOT = { area_sqft: 45000, frontage_ft: 250, setback_ft: 110, side_ft: 12, rear_ft: 20, height_ft: 30, cover_pct: 10,
  facts: { use: 'residential', water: 'nontidal', shore: 'gpa' } };

// ---- load ----
t('the tiny pack loads', () => assert.strictEqual(G.load(tiny()).ok, true));
t('the Maine pack loads', () => assert.strictEqual(G.load(MAINE).ok, true));
t('load returns canonical text, keys sorted', () => {
  const r = G.load(tiny());
  assert.strictEqual(r.text, G.canonical(r.pack));
  assert.ok(r.text.startsWith('{"board":'));
});
t('load does not touch the caller\'s pack', () => { const p = tiny(), s = JSON.stringify(p); G.load(p); assert.strictEqual(JSON.stringify(p), s); });
t('pack-not-object', () => { assert.strictEqual(lawOf([]), 'pack-not-object'); assert.strictEqual(lawOf(null), 'pack-not-object'); });
t('pack-keys: extra and missing', () => {
  assert.strictEqual(mut((p) => { p.extra = 1; }), 'pack-keys');
  assert.strictEqual(mut((p) => { delete p.words; }), 'pack-keys');
});
t('pack-id-bad', () => assert.strictEqual(mut((p) => { p.pack = 'Maine!'; }), 'pack-id-bad'));
t('version-bad', () => { assert.strictEqual(mut((p) => { p.version = 0; }), 'version-bad'); assert.strictEqual(mut((p) => { p.version = 1.5; }), 'version-bad'); });
t('law-read-bad: not a calendar date', () => {
  assert.strictEqual(mut((p) => { p.law_read = '2026-02-30'; }), 'law-read-bad');
  assert.strictEqual(mut((p) => { p.law_read = '2026-11-20T00:00'; }), 'law-read-bad');
});
t('dates: leap years', () => {
  assert.strictEqual(G.isDate('2024-02-29'), true); assert.strictEqual(G.isDate('2100-02-29'), false);
  assert.strictEqual(G.isDate('2000-02-29'), true); assert.strictEqual(G.isDate('2026-13-01'), false);
});
t('latitude-bad', () => {
  assert.strictEqual(mut((p) => { p.latitude_band = [4700, 4300]; }), 'latitude-bad');
  assert.strictEqual(mut((p) => { p.latitude_band = [4300, 9001]; }), 'latitude-bad');
  assert.strictEqual(mut((p) => { p.latitude_band = [43.0, 47.5]; }), 'latitude-bad');
});
t('sources-bad and source-bad', () => {
  assert.strictEqual(mut((p) => { p.sources = {}; }), 'sources-bad');
  assert.strictEqual(mut((p) => { p.sources.s1.url = 'x'; }), 'source-bad');
  assert.strictEqual(mut((p) => { p.sources.s1.cite = 'café'; }), 'source-bad');
});
t('source-after-read: a source amended after the pack was read', () =>
  assert.strictEqual(mut((p) => { p.sources.s1.amended = '2026-11-21'; }), 'source-after-read'));
t('districts-bad', () => assert.strictEqual(mut((p) => { p.districts = {}; }), 'districts-bad'));
t('district-id-bad', () => assert.strictEqual(mut((p) => { p.districts.Bad = p.districts.town; }), 'district-id-bad'));
t('district-keys', () => assert.strictEqual(mut((p) => { p.districts.town.zone = 1; }), 'district-keys'));
t('district-name-bad', () => assert.strictEqual(mut((p) => { p.districts.town.name = 'x'.repeat(81); }), 'district-name-bad'));
t('district-kind-bad', () => assert.strictEqual(mut((p) => { p.districts.town.kind = 'urban'; }), 'district-kind-bad'));
t('frontage-on-bad', () => assert.strictEqual(mut((p) => { p.districts.town.frontage_on = 'river'; }), 'frontage-on-bad'));
t('district-source-unknown', () => assert.strictEqual(mut((p) => { p.districts.town.source = 's2'; }), 'district-source-unknown'));
t('rules-keys', () => assert.strictEqual(mut((p) => { delete p.districts.town.rules.cover_pct; }), 'rules-keys'));
t('rule-rows-bad', () => {
  assert.strictEqual(mut((p) => { p.districts.town.rules.height_ft = []; }), 'rule-rows-bad');
  assert.strictEqual(mut((p) => { p.districts.town.rules.height_ft = [{ value: 3 }]; }), 'rule-rows-bad');
});
t('row-when-bad: unknown fact, and a value outside the fact\'s vocabulary', () => {
  assert.strictEqual(mut((p) => { p.districts.town.rules.height_ft = [{ when: { soil: 'sand' }, value: 3 }]; }), 'row-when-bad');
  assert.strictEqual(mut((p) => { p.districts.town.rules.height_ft = [{ when: { use: 'farm' }, value: 3 }]; }), 'row-when-bad');
});
t('row-value-bad: negative, fractional, past the bound, a stray string', () => {
  for (const v of [-1, 2.5, 101, 'none']) assert.strictEqual(mut((p) => { p.districts.town.rules.cover_pct = one(v); }), 'row-value-bad');
});
t('a row value may be a natural, null (the law sets none) or "unread"', () => {
  for (const v of [0, 100, null, 'unread']) { const p = tiny(); p.districts.town.rules.cover_pct = one(v); assert.strictEqual(G.load(p).ok, true); }
});
t('rule-incomplete: a combination of the named facts no row covers', () => {
  const p = tiny(); p.districts.shore.rules.setback_ft = [{ when: { shore: 'gpa' }, value: 100 }];
  const r = G.load(p);
  assert.strictEqual(r.law, 'rule-incomplete');
  assert.ok(r.at.endsWith('{"shore":"other"}'));
});
t('rule-incomplete over a cross product: use x water', () => {
  const p = tiny(); p.districts.shore.rules.lot_area_sqft = [{ when: { use: 'residential', water: 'tidal' }, value: 1 },
    { when: { use: 'nonresidential' }, value: 2 }, { when: { use: 'recreation' }, value: 3 }];
  const r = G.load(p); assert.strictEqual(r.law, 'rule-incomplete'); assert.ok(r.at.includes('"water":"nontidal"'));
});
t('board-bad and share-bad', () => {
  assert.strictEqual(mut((p) => { p.board.undue_hardship = ['A', 'B', 'C']; }), 'board-bad');
  assert.strictEqual(mut((p) => { p.board.practical_difficulty = 'no'; }), 'board-bad');
  for (const s of ['3/2', '0/2', '1/0', 'half', '01/2']) assert.strictEqual(mut((p) => { p.board.general_share = s; }), 'share-bad');
});
t('words: incomplete, unknown, bad', () => {
  assert.strictEqual(mut((p) => { delete p.words.variance; }), 'words-incomplete');
  assert.strictEqual(mut((p) => { p.words.motto = 'x'; }), 'words-unknown');
  assert.strictEqual(mut((p) => { p.words.banner = ''; }), 'word-bad');
  assert.strictEqual(mut((p) => { p.words = 'x'; }), 'words-bad');
});
t('the first law wins, in walk order', () => {
  const p = tiny(); p.version = 0; p.words = 'x'; assert.strictEqual(lawOf(p), 'version-bad');
  const q = tiny(); delete q.districts.town.rules.cover_pct; q.districts.shore.kind = 'x'; assert.strictEqual(lawOf(q), 'district-kind-bad');
});

// ---- check ----
t('a conforming shore lot: one finding per rule, in order, with the numbers', () => {
  const r = G.check(tiny(), 'shore', LOT);
  assert.strictEqual(r.verdict, 'conforms');
  assert.deepStrictEqual(r.findings.map((f) => f.rule), G.RULE_KEYS);
  assert.deepStrictEqual(r.findings[0], { rule: 'lot_area_sqft', need: 40000, have: 45000, verdict: 'pass', by: 5000 });
  assert.strictEqual(r.findings[2].need, 100);
});
t('fails: the denial names the rule and by how much', () => {
  const lot = clone(LOT); lot.frontage_ft = 180;
  const r = G.check(tiny(), 'shore', lot);
  assert.strictEqual(r.verdict, 'fails');
  assert.deepStrictEqual(r.findings[1], { rule: 'frontage_ft', need: 200, have: 180, verdict: 'fail', by: -20 });
});
t('min rules pass at the line, max rules pass at the cap', () => {
  const lot = clone(LOT); lot.area_sqft = 40000; lot.height_ft = 35; lot.cover_pct = 20;
  const f = G.check(tiny(), 'shore', lot).findings;
  assert.strictEqual(f[0].verdict, 'pass'); assert.strictEqual(f[3].verdict, 'pass'); assert.strictEqual(f[4].verdict, 'pass');
  lot.height_ft = 36; assert.strictEqual(G.check(tiny(), 'shore', lot).findings[5].verdict, 'fail');
});
t('first match: a later default row', () => {
  const lot = clone(LOT); lot.facts.use = 'recreation';
  assert.strictEqual(G.check(tiny(), 'shore', lot).findings[0].need, 60000);
});
t('cant-tell names the facts the answer turns on', () => {
  const lot = clone(LOT); delete lot.facts.water;
  const f = G.check(tiny(), 'shore', lot).findings[0];
  assert.strictEqual(f.verdict, 'cant-tell'); assert.deepStrictEqual(f.needs, ['water']);
});
t('a missing fact that cannot change the answer is not asked for', () => {
  const lot = clone(LOT); lot.facts = { use: 'nonresidential', shore: 'gpa' };
  const f = G.check(tiny(), 'shore', lot).findings[0];
  assert.strictEqual(f.need, 60000); assert.strictEqual(f.verdict, 'fail');
});
t('none: the law sets no number', () => {
  const f = G.check(tiny(), 'town', { area_sqft: 30000, frontage_ft: 120, setback_ft: 30, height_ft: 90, facts: {} }).findings;
  assert.deepStrictEqual(f[5], { rule: 'height_ft', need: null, have: 90, verdict: 'none', by: null });
});
t('unread: the pack did not read the rule, so cant-tell, never a pass', () => {
  const r = G.check(tiny(), 'town', { area_sqft: 30000, frontage_ft: 120, setback_ft: 30, cover_pct: 0, facts: {} });
  assert.strictEqual(r.findings[6].unread, true); assert.strictEqual(r.findings[6].verdict, 'cant-tell'); assert.strictEqual(r.verdict, 'cant-tell');
});
t('a missing measure is cant-tell; a failure still wins the verdict', () => {
  const r = G.check(tiny(), 'shore', { area_sqft: 1, facts: LOT.facts });
  assert.strictEqual(r.findings[1].verdict, 'cant-tell'); assert.strictEqual(r.verdict, 'fails');
});
t('check refusals: district-unknown, lot laws, and a broken pack', () => {
  assert.strictEqual(G.check(tiny(), 'nope', LOT).law, 'district-unknown');
  assert.strictEqual(G.check(tiny(), 'shore', []).law, 'lot-not-object');
  assert.strictEqual(G.check(tiny(), 'shore', { area_sqft: 1 }).law, 'lot-keys');
  assert.strictEqual(G.check(tiny(), 'shore', { zone: 1, facts: {} }).law, 'lot-keys');
  assert.strictEqual(G.check(tiny(), 'shore', { area_sqft: -1, facts: {} }).law, 'lot-number-bad');
  assert.strictEqual(G.check(tiny(), 'shore', { cover_pct: 101, facts: {} }).law, 'lot-number-bad');
  assert.strictEqual(G.check(tiny(), 'shore', { facts: { use: 'farm' } }).law, 'fact-bad');
  const p = tiny(); p.version = 0; assert.strictEqual(G.check(p, 'shore', LOT).law, 'version-bad');
});

// ---- the Maine pack, read 2026-11-20 against the law as amended ----
const ME = (d, lot) => G.check(MAINE, d, lot);
t('Maine: the shoreland seven and five inland districts', () => {
  const ds = Object.keys(MAINE.districts);
  assert.strictEqual(ds.filter((d) => MAINE.districts[d].kind === 'shoreland').length, 7);
  assert.strictEqual(ds.filter((d) => MAINE.districts[d].kind === 'inland').length, 6);
});
t('Maine: Chapter 1000 sec. 15(A) lots, by use and water', () => {
  const need = (facts) => ME('sz-lr', { facts }).findings.slice(0, 2).map((f) => f.need);   // lots turn on use and water only
  assert.deepStrictEqual(need({ use: 'residential', water: 'tidal' }), [30000, 150]);
  assert.deepStrictEqual(need({ use: 'residential', water: 'nontidal' }), [40000, 200]);
  assert.deepStrictEqual(need({ use: 'nonresidential', water: 'tidal' }), [40000, 200]);
  assert.deepStrictEqual(need({ use: 'nonresidential', water: 'nontidal' }), [60000, 300]);
  assert.deepStrictEqual(need({ use: 'recreation', water: 'tidal' }), [40000, 200]);
});
t('Maine: Commercial Fisheries/Maritime sets no lot for a tidal nonresidential use', () => {
  const f = ME('sz-cfma', { facts: { use: 'nonresidential', water: 'tidal', structure: 'principal', river: 'other' } }).findings;
  assert.strictEqual(f[0].verdict, 'none'); assert.strictEqual(f[1].verdict, 'none'); assert.strictEqual(f[2].verdict, 'none');
});
t('Maine: setbacks 100 (GPA) and 75, General Development I 25, Resource Protection 250', () => {
  const sb = (d, shore) => ME(d, { facts: { shore, structure: 'principal', river: 'other', rp_allowed: 'no' } }).findings[2].need;
  assert.strictEqual(sb('sz-lr', 'gpa'), 100); assert.strictEqual(sb('sz-lr', 'other'), 75);
  assert.strictEqual(sb('sz-gd1', 'gpa'), 25); assert.strictEqual(sb('sz-rp', 'other'), 250);
});
t('Maine: the 35-foot cap where Chapter 1000 sets it, none in the General Development districts', () => {
  const P = { structure: 'principal' };
  for (const d of ['sz-rp', 'sz-lr', 'sz-lc', 'sz-sp']) assert.strictEqual(ME(d, { facts: P }).findings[5].need, 35);
  for (const d of ['sz-gd1', 'sz-gd2', 'sz-cfma']) assert.strictEqual(ME(d, { facts: P }).findings[5].verdict, 'none');
});
t('Maine: non-vegetated cover 20%, 70% in General Development beside coastal wetland or a free river', () => {
  assert.strictEqual(ME('sz-gd2', { facts: { adjoins: 'coastal-or-free-river', structure: 'principal' } }).findings[6].need, 70);
  assert.strictEqual(ME('sz-gd2', { facts: { adjoins: 'other', structure: 'principal' } }).findings[6].need, 20);
  assert.strictEqual(ME('sz-cfma', { facts: { structure: 'principal' } }).findings[6].need, 70);
});
t('Maine: Durham\'s front setback by use; Cumberland\'s unread rules stay cant-tell', () => {
  assert.strictEqual(ME('durham-rra', { facts: { use: 'residential' } }).findings[2].need, 50);
  assert.strictEqual(ME('durham-rra', { facts: { use: 'recreation' } }).findings[2].need, 100);
  assert.strictEqual(ME('cumberland-rr1', { facts: {} }).findings[5].unread, true);
});

// ---- capacity, the critical depth ----
t('capacity: a 10-acre square on a pond holds 10 by area and 3 by frontage (the Derived Insight)', () => {
  const r = G.capacity(MAINE, 'sz-lr', { area_sqft: 435600, frontage_ft: 660, facts: { use: 'residential', water: 'nontidal' } });
  assert.deepStrictEqual([r.by_area, r.by_frontage, r.lots, r.binds, r.critical_depth_ft], [10, 3, 3, 'frontage', '200/1']);
});
t('capacity: every Chapter 1000 row has a 200-foot critical depth', () => {
  for (const use of ['residential', 'nonresidential', 'recreation']) for (const water of ['tidal', 'nontidal']) {
    assert.strictEqual(G.capacity(MAINE, 'sz-lr', { facts: { use, water } }).critical_depth_ft, '200/1');
  }
});
t('capacity: area binds, both bind, none, and cant-tell', () => {
  const r = G.capacity(tiny(), 'town', { area_sqft: 50000, frontage_ft: 1000, facts: {} });
  assert.deepStrictEqual([r.lots, r.binds, r.critical_depth_ft], [2, 'area', '200/1']);
  assert.strictEqual(G.capacity(tiny(), 'town', { area_sqft: 40000, frontage_ft: 200, facts: {} }).binds, 'both');
  const c = G.capacity(MAINE, 'sz-cfma', { area_sqft: 9, frontage_ft: 9, facts: { use: 'nonresidential', water: 'tidal' } });
  assert.deepStrictEqual([c.lots, c.binds, c.critical_depth_ft], [null, 'none', null]);
  assert.strictEqual(G.capacity(tiny(), 'shore', { area_sqft: 1, frontage_ft: 1, facts: {} }).verdict, 'cant-tell');
  assert.strictEqual(G.capacity(MAINE, 'sz-lr', { facts: { use: 'residential', water: 'tidal' } }).verdict, 'cant-tell');
});
t('capacity: the critical depth is in lowest terms', () => {
  const p = tiny(); p.districts.town.rules.lot_area_sqft = one(20000); p.districts.town.rules.frontage_ft = one(150);
  assert.strictEqual(G.capacity(p, 'town', { facts: {} }).critical_depth_ft, '400/3');
});

// ---- stamp ----
t('stamp: the banner, the date read, each source with its amendment, in id order', () => {
  assert.strictEqual(G.stamp(tiny()).line, 'A model, not the law. Read 2026-11-20: Rule 1, sec. 2 (amended 2015-01-26).');
  const line = G.stamp(MAINE).line;
  assert.ok(line.startsWith('A model of Maine law, not the law. Read 2026-11-20: 06-096 C.M.R. ch. 1000'));
  assert.ok(line.indexOf('(amended 2015-01-26)') < line.indexOf('Cumberland') && line.indexOf('Cumberland') < line.indexOf('Durham'));
});
t('stamp refuses a broken pack', () => { const p = tiny(); p.words.banner = ''; assert.strictEqual(G.stamp(p).law, 'word-bad'); });

// ---- determinism, purity, CLI ----
t('determinism: the same inputs give the same canonical answer', () => {
  assert.strictEqual(G.canonical(G.check(MAINE, 'sz-lr', LOT)), G.canonical(G.check(clone(MAINE), 'sz-lr', clone(LOT))));
});
t('the module half reads no clock, randomness, network or file', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  const lib = src.slice(0, src.indexOf('// ---- CLI'));
  for (const w of [/\bDate\b/, /Math\.random/, /require\(/, /process\./, /setTimeout/]) assert.ok(!w.test(lib), String(w));
});
t('the printed edge is in the header and --help', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  assert.ok(src.replace(/\n\/\/ /g, ' ').includes('it does NOT decide a variance, draw a map, read an ordinance'));
  assert.ok(G.EDGE.includes('claim to be the law'));
});
t('the browser attach', () => {
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(FILE, 'utf8'), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['place-pack'].check, 'function');
});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'place-pack-'));
const W = (n, v) => { const p = path.join(tmp, n); fs.writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); return p; };
const run = (...a) => spawnSync(process.execPath, [FILE, ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });
t('CLI load prints the canonical pack', () => {
  const r = run('load', W('m.json', MAINE)); assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, G.load(MAINE).text + '\n');
});
t('CLI check and capacity print canonical JSON; a failing lot exits 0', () => {
  const lot = clone(LOT); lot.frontage_ft = 1;
  const r = run('check', W('m.json', MAINE), W('c.json', { district: 'sz-lr', lot }));
  assert.strictEqual(r.status, 0); assert.strictEqual(JSON.parse(r.stdout).verdict, 'fails');
  const c = run('capacity', W('m.json', MAINE), W('c2.json', { district: 'sz-lr', lot: { area_sqft: 435600, frontage_ft: 660, facts: { use: 'residential', water: 'nontidal' } } }));
  assert.strictEqual(JSON.parse(c.stdout).lots, 3);
});
t('CLI stamp', () => { const r = run('stamp', W('m.json', MAINE)); assert.strictEqual(JSON.parse(r.stdout).line, G.stamp(MAINE).line); });
t('CLI refusals: exit 3 with one JSON line', () => {
  const bad = clone(MAINE); bad.version = 0;
  let r = run('load', W('b.json', bad)); assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).law, 'version-bad');
  r = run('load', W('u.json', '{nope')); assert.strictEqual(JSON.parse(r.stderr).law, 'pack-unreadable');
  r = run('check', W('m.json', MAINE), W('cu.json', '{')); assert.strictEqual(JSON.parse(r.stderr).law, 'case-unreadable');
  r = run('check', W('m.json', MAINE), W('cb.json', { district: 'sz-lr' })); assert.strictEqual(JSON.parse(r.stderr).law, 'case-bad');
});
t('CLI usage exits 2; --help exits 0', () => {
  assert.strictEqual(run().status, 2); assert.strictEqual(run('check', 'x').status, 2); assert.strictEqual(run('fold', 'x').status, 2);
  assert.strictEqual(run('--help').status, 0);
});
t('CLI: a big pack\'s canonical text through a pipe, whole', () => {
  const p = tiny();
  for (let i = 0; i < 400; i++) p.districts['d' + i] = clone(p.districts.shore);
  const want = G.load(p).text + '\n';
  assert.ok(want.length > 65536);
  const r = spawnSync('bash', ['-c', `"${process.execPath}" "${FILE}" load "${W('big.json', p)}" | cat`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.strictEqual(r.stdout, want);
});

// ---- Outside Read the-plat-place-pack/1 (Codex, 20 Nov 2026): each finding's case, held ----
const LR = (facts, lot) => G.check(MAINE, 'sz-lr', Object.assign({ facts }, lot || {}));
const fnd = (r, rule) => r.findings.find((f) => f.rule === rule);
// kills: the 125-foot Significant River Segment row dropped from the shoreland setback (pack-data kill sheet PD1)
t('read 1 #1: a principal structure on a Significant River Segment is set back 125 feet', () => {
  const f = fnd(LR({ use: 'residential', water: 'nontidal', shore: 'other', river: 'significant', structure: 'principal' }, { setback_ft: 100 }), 'setback_ft');
  assert.deepStrictEqual([f.need, f.verdict, f.by], [125, 'fail', -25]);
  assert.strictEqual(fnd(LR({ shore: 'other', river: 'significant', structure: 'accessory' }), 'setback_ft').need, 75);
  assert.strictEqual(fnd(LR({ shore: 'gpa', river: 'other', structure: 'water-dependent' }), 'setback_ft').verdict, 'none');
});
// kills: Resource Protection's 250 feet lost for objects the district does not allow (pack-data kill sheet PD2)
t('read 1 #2: Resource Protection: 250 feet unless the object is one the district allows', () => {
  const rp = (rp_allowed) => fnd(G.check(MAINE, 'sz-rp', { setback_ft: 100, facts: { rp_allowed, shore: 'other', river: 'other', structure: 'principal' } }), 'setback_ft');
  assert.deepStrictEqual([rp('no').need, rp('no').verdict], [250, 'fail']);
  assert.deepStrictEqual([rp('yes').need, rp('yes').verdict], [75, 'pass']);
});
t('read 1 #3: heights: Durham schools 50 feet; Chapter 1000 exempts structures with no floor area', () => {
  assert.strictEqual(fnd(G.check(MAINE, 'durham-rra', { height_ft: 45, facts: { structure: 'school-municipal' } }), 'height_ft').verdict, 'pass');
  assert.strictEqual(fnd(LR({ structure: 'no-floor-area' }, { height_ft: 60 }), 'height_ft').verdict, 'none');
  assert.strictEqual(fnd(LR({ structure: 'principal' }, { height_ft: 36 }), 'height_ft').verdict, 'fail');
});
t('read 1 #4: public boat launches are exempt from the 20% cover limit', () => {
  assert.strictEqual(fnd(LR({ structure: 'boat-launch' }, { cover_pct: 30 }), 'cover_pct').verdict, 'none');
  assert.strictEqual(fnd(G.check(MAINE, 'sz-gd2', { cover_pct: 30, facts: { adjoins: 'coastal-or-free-river', structure: 'boat-launch' } }), 'cover_pct').unread, true);
});
t('read 1 #5: front, side and rear are three rules', () => {
  const c = G.check(MAINE, 'cumberland-rr1', { setback_ft: 60, side_ft: 30, rear_ft: 60, facts: {} });
  assert.deepStrictEqual([fnd(c, 'setback_ft').verdict, fnd(c, 'side_ft').verdict, fnd(c, 'rear_ft').need, fnd(c, 'rear_ft').verdict], ['pass', 'pass', 75, 'fail']);
  const d = G.check(MAINE, 'durham-rra', { side_ft: 25, facts: { use: 'residential' } });
  assert.deepStrictEqual([fnd(d, 'side_ft').need, fnd(d, 'side_ft').verdict], [20, 'pass']);
});
t('maine-wells-village (pack v9): the one district a half-acre village lot can be divided under, each number as the town prints it', () => {
  const lot = (o) => G.check(MAINE, 'wells-rb', Object.assign({ facts: { use: 'residential', structure: 'principal' } }, o));
  const need = (r, k) => r.findings.find((f) => f.rule === k).need, v = (r, k) => r.findings.find((f) => f.rule === k).verdict;
  const r = lot({ area_sqft: 5000, frontage_ft: 50, setback_ft: 15, side_ft: 6, rear_ft: 6, height_ft: 30, cover_pct: 60 });
  assert.strictEqual(r.verdict, 'conforms');
  assert.deepStrictEqual(['lot_area_sqft', 'frontage_ft', 'setback_ft', 'side_ft', 'rear_ft', 'height_ft', 'cover_pct'].map((k) => need(r, k)), [5000, 50, 15, 6, 6, 30, 60]);
  assert.strictEqual(v(lot({ area_sqft: 4999 }), 'lot_area_sqft'), 'fail');
  assert.strictEqual(v(lot({ height_ft: 31 }), 'height_ft'), 'fail');
  assert.strictEqual(MAINE.districts['wells-rb'].frontage_on, 'road');
  assert.strictEqual(MAINE.sources.wells.amended, '2025-11-04'); assert.ok(MAINE.sources.wells.cite.includes('145-22(F)') && MAINE.sources.wells.cite.includes('read 2026-12-19'));
  // 48 m square, 24,800 square feet and 157 feet of road: frontage runs out before area does
  const c = G.capacity(MAINE, 'wells-rb', { area_sqft: 24799, frontage_ft: 157, facts: {} });
  assert.deepStrictEqual([c.by_area, c.by_frontage, c.lots, c.binds, c.critical_depth_ft], [4, 3, 3, 'frontage', '100/1']);
});
t('read 1 #6: the sources carry the editions read on 20 Nov 2026', () => {
  assert.strictEqual(MAINE.sources.durham.amended, '2026-06-13'); assert.ok(MAINE.sources.durham.cite.includes('250-4.2'));
  assert.strictEqual(MAINE.sources.cumberland.amended, '2025-11-24');
});
t('read 1 #7: needs names only the facts that change the answer on their own', () => {
  const p = tiny();
  p.districts.town.rules.height_ft = [{ when: { use: 'residential' }, value: 35 }, { when: { use: 'nonresidential' }, value: 40 },
    { when: { use: 'recreation', water: 'tidal' }, value: 45 }, { when: { use: 'recreation', water: 'nontidal' }, value: 45 }];
  assert.deepStrictEqual(G.check(p, 'town', { facts: {} }).findings[5].needs, ['use']);
});
t('read 1 #8: laws by phase: unknown words before bad ones, source shapes before dates, conditions before values', () => {
  assert.strictEqual(mut((p) => { p.words.banner = ''; p.words.zzz = 'x'; }), 'words-unknown');
  assert.strictEqual(mut((p) => { p.sources.s1.amended = '2030-01-01'; p.sources.s2 = { cite: 'x' }; }), 'source-bad');
  assert.strictEqual(mut((p) => { p.districts.town.rules.height_ft = [{ when: {}, value: -1 }, { when: { soil: 'x' }, value: 1 }]; }), 'row-when-bad');
});
t('read 1 #9: a key holding a comma is not two keys', () => {
  assert.strictEqual(mut((p) => { const a = p.latitude_band, b = p.law_read; delete p.latitude_band; delete p.law_read; p['latitude_band,law_read'] = [a, b]; }), 'pack-keys');
});
t('read 1 #11: a zero area minimum has a critical depth of 0/1', () => {
  const p = tiny(); p.districts.town.rules.lot_area_sqft = one(0);
  assert.strictEqual(G.capacity(p, 'town', { facts: {} }).critical_depth_ft, '0/1');
  p.districts.town.rules.frontage_ft = one(0); assert.strictEqual(G.capacity(p, 'town', { facts: {} }).critical_depth_ft, null);
});

// kills: the CLI opens the case before judging the pack, so a missing case masks a bad pack
t('the CLI judges the pack before it opens the case (a sweep of lattice-lookup read 1 f3)', () => {
  const bad = path.join(tmp, 'bad-pack.json');
  fs.writeFileSync(bad, JSON.stringify({ pack: 'x' }));
  const r = spawnSync(process.execPath, [path.join(__dirname, 'place-pack.js'), 'check', bad, path.join(tmp, 'no-case.json')], { encoding: 'utf8' });
  assert.strictEqual(r.status, 3);
  assert.strictEqual(JSON.parse(r.stderr).law, 'pack-keys');
});

t('the reader runs no caller code: a getter at any judged place fails that place\'s own law and path, in the same order', () => {
  let ran = 0;
  const def = (o, k, v) => { Object.defineProperty(o, k, { get() { ran++; return v; }, enumerable: true }); return o; };
  const why = (r) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 160)); return [r.law, r.at]; };
  const at = (fn) => { const p = tiny(); fn(p); return why(G.load(p)); };
  assert.deepStrictEqual(at((p) => def(p, 'pack', 'tiny')), ['pack-id-bad', 'pack']);
  assert.deepStrictEqual(at((p) => def(p, 'version', 1)), ['version-bad', 'version']);
  assert.deepStrictEqual(at((p) => def(p, 'law_read', '2026-11-20')), ['law-read-bad', 'law_read']);
  assert.deepStrictEqual(at((p) => def(p.latitude_band, '0', 4300)), ['latitude-bad', 'latitude_band']);
  assert.deepStrictEqual(at((p) => def(p, 'sources', tiny().sources)), ['sources-bad', 'sources']);
  assert.deepStrictEqual(at((p) => def(p.sources.s1, 'amended', '2015-01-26')), ['source-bad', 'sources.s1']);
  assert.deepStrictEqual(at((p) => def(p.districts, 'shore', tiny().districts.shore)), ['district-keys', 'districts.shore']);
  assert.deepStrictEqual(at((p) => def(p.districts.shore, 'name', 'Shore')), ['district-name-bad', 'districts.shore.name']);
  assert.deepStrictEqual(at((p) => def(p.districts.shore, 'source', 's1')), ['district-source-unknown', 'districts.shore.source']);
  assert.deepStrictEqual(at((p) => def(p.districts.shore.rules, 'side_ft', one(10))), ['rule-rows-bad', 'districts.shore.rules.side_ft']);
  assert.deepStrictEqual(at((p) => def(p.districts.shore.rules.side_ft, '0', { when: {}, value: 10 })), ['rule-rows-bad', 'districts.shore.rules.side_ft[0]']);
  assert.deepStrictEqual(at((p) => def(p.districts.shore.rules.frontage_ft[0].when, 'use', 'residential')), ['row-when-bad', 'districts.shore.rules.frontage_ft[0].when.use']);
  assert.deepStrictEqual(at((p) => def(p.districts.shore.rules.side_ft[0], 'value', 10)), ['row-value-bad', 'districts.shore.rules.side_ft[0].value']);
  assert.deepStrictEqual(at((p) => def(p.board, 'undue_hardship', ['A', 'B', 'C', 'D'])), ['board-bad', 'board']);
  assert.deepStrictEqual(at((p) => def(p.board, 'general_share', '1/2')), ['share-bad', 'board.general_share']);
  assert.deepStrictEqual(at((p) => def(p.words, 'banner', 'Model.')), ['word-bad', 'words.banner']);
  const hid = tiny(); Object.defineProperty(hid, 'extra', { value: 1, enumerable: false }); assert.deepStrictEqual(why(G.load(hid)), ['pack-keys', '']);
  const hs = tiny(); Object.defineProperty(hs.sources.s1, 'x', { value: 1, enumerable: false }); assert.deepStrictEqual(why(G.load(hs)), ['source-bad', 'sources.s1']);
  // the lot: every measure and fact by descriptor, closed over every own key
  const lot = () => clone(LOT);
  assert.deepStrictEqual(why(G.check(tiny(), 'shore', def(lot(), 'height_ft', 30))), ['lot-number-bad', 'lot']);
  assert.deepStrictEqual(why(G.check(tiny(), 'shore', def(lot(), 'facts', LOT.facts))), ['fact-bad', 'lot']);
  let l = lot(); def(l.facts, 'use', 'residential'); assert.deepStrictEqual(why(G.check(tiny(), 'shore', l)), ['fact-bad', 'lot']);
  l = lot(); Object.defineProperty(l, 'extra', { value: 1, enumerable: false }); assert.deepStrictEqual(why(G.check(tiny(), 'shore', l)), ['lot-keys', 'lot']);
  // the answers are built from what was judged: the caller's own map, iterator and later edits never reach them
  const p = tiny();
  p.latitude_band.map = () => { ran++; return [0, 1]; };
  p.board.undue_hardship.map = () => { ran++; return ['Z']; };
  p.districts.shore.rules.frontage_ft[Symbol.iterator] = function* () { ran++; };
  const L = G.load(p);
  assert.strictEqual(L.ok, true);
  assert.deepStrictEqual([L.pack.latitude_band, L.pack.board.undue_hardship], [[4300, 4700], ['A', 'B', 'C', 'D']]);
  const c = G.check(p, 'shore', lot());
  assert.strictEqual(c.ok, true);
  assert.strictEqual(c.verdict, G.check(tiny(), 'shore', lot()).verdict);
  assert.deepStrictEqual(G.capacity(p, 'shore', lot()), G.capacity(tiny(), 'shore', lot()));
  assert.strictEqual(G.stamp(p).line, G.stamp(tiny()).line);
  assert.strictEqual(ran, 0);
});
t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else', () => {
  let ran = 0;
  assert.strictEqual(G.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1]; a.map = () => ['99'];
  assert.strictEqual(G.canonical(a), '[1]');
  assert.strictEqual(G.canonical({ get x() { throw new Error('boom'); } }), null);
  assert.strictEqual(G.canonical([1, , 3]), null);
  assert.strictEqual(G.canonical({ b: [1, 'two', null, true], a: { y: 0.5 } }), '{"a":{"y":0.5},"b":[1,"two",null,true]}');
  assert.strictEqual(ran, 0);
});

fs.rmSync(tmp, { recursive: true, force: true });

// ---- v1.3: the optional siting section, read by the house's place-siting block (utility-sources D5) ----
const SITING = { law_read: '2026-11-19', sources: { ch241: { amended: '2023-09-23', cite: '10-144 C.M.R. ch. 241, sec. 8' } },
  rules: [{ id: 'septic-private-well', kind: 'septic', shape: 'distance', target: 'well', source: 'ch241', rows: [{ when: {}, ft: 100 }] }] };
t('v1.3: a pack may carry a siting section; it loads and comes back in the pack', () => {
  const p = tiny(); p.siting = clone(SITING);
  const r = G.load(p);
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(r.pack.siting, SITING);
  assert.ok(G.load(tiny()).ok, 'a pack with no siting section still loads');
});
t('v1.3: a broken siting section is refused by the block\'s law, at siting.<path>, after every other law', () => {
  const law = (fn) => { const p = tiny(); p.siting = clone(SITING); fn(p); const r = G.load(p); assert.strictEqual(r.ok, false); return [r.law, r.at]; };
  assert.deepStrictEqual(law((p) => { p.siting.rules[0].kind = 'tie'; }), ['siting-kind-bad', 'siting.rules.0.kind']);
  assert.deepStrictEqual(law((p) => { p.siting = []; }), ['siting-bad', 'siting']);
  assert.deepStrictEqual(law((p) => { p.siting.law_read = '2026-02-30'; }), ['siting-law-read-bad', 'siting.law_read']);
  assert.deepStrictEqual(law((p) => { p.siting.rules[0].rows[0].ft = 0; }), ['siting-row-bad', 'siting.rules.0.rows.0.ft']);
  assert.deepStrictEqual(law((p) => { p.siting.rules[0].kind = 'tie'; p.words.banner = ''; }), ['word-bad', 'words.banner']);
  const extra = tiny(); extra.siting = clone(SITING); extra.other = 1;
  assert.strictEqual(G.load(extra).law, 'pack-keys');
});
t('v1.3: the Maine pack carries Chapter 241\'s field column, and the stamp prints the siting reading', () => {
  const r = G.load(MAINE);
  assert.ok(r.ok, JSON.stringify(r));
  assert.ok(MAINE.version >= 3);
  const ids = r.pack.siting.rules.map((x) => x.id);
  assert.deepStrictEqual(ids, ['septic-private-well', 'septic-public-well', 'septic-water-line', 'septic-major-water',
    'septic-minor-water', 'septic-building', 'septic-property-line']);
  assert.deepStrictEqual(r.pack.siting.rules.map((x) => x.rows.map((w) => [w.when.foundation || '', w.ft])),   // Table 8A's field column
    [[['', 100]], [['', 300]], [['', 10]], [['', 100]], [['', 50]], [['basement', 20], ['slab', 15]], [['', 10]]]);
  const line = G.stamp(MAINE).line;
  assert.ok(line.endsWith(' Siting read 2026-11-19: 10-144 C.M.R. ch. 241, Subsurface Wastewater Disposal Rules, sec. 8, Table 8A (disposal field, first-time system under 1,000 gpd) (amended 2023-09-23).'), line);
  const p = tiny(); assert.ok(!G.stamp(p).line.includes('Siting'));
});
// ---- v1.4: the optional runoff section, the cover table a commission judges a peak with ----
const RUNOFF = { read: '2026-12-01', sources: { tx: { cite: 'TxDOT HDM Table 4-10', read: '2026-12-01' },
  kf: { cite: 'Kirpich factors', read: '2026-12-01' } },
  covers: { 'lawn-sandy': { c: 15, c_source: 'tx', k: 20, k_source: 'kf' }, roof: { c: 95, c_source: 'tx', k: 4, k_source: 'kf' } } };
t('v1.4: a pack may carry a runoff section; it loads whole and runoffCovers gives the commission\'s {kind: {c, k}}', () => {
  const p = tiny(); p.runoff = clone(RUNOFF);
  const r = G.load(p);
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(r.pack.runoff, RUNOFF);
  assert.deepStrictEqual(G.runoffCovers(r.pack), { 'lawn-sandy': { c: 15, k: 20 }, roof: { c: 95, k: 4 } });
  assert.strictEqual(G.runoffCovers(G.load(tiny()).pack), null, 'no section, no table');
  const both = tiny(); both.siting = clone(SITING); both.runoff = clone(RUNOFF);
  assert.ok(G.load(both).ok, 'a pack may carry both sections');
});
// ---- v1.5: a cover may name its curve number's row (TR-55 cover and soil group), for the curve-number gift ----
const RUNOFF_CN = { read: '2026-12-02', sources: { tx: { cite: 'TxDOT HDM Table 4-10', read: '2026-12-01' },
  kf: { cite: 'Kirpich factors', read: '2026-12-01' }, tr55: { cite: 'TR-55 Table 2-2a', read: '2026-12-02' } },
  covers: { 'lawn-heavy': { c: 22, c_source: 'tx', k: 20, k_source: 'kf', cn_cover: 'open-space-good', cn_group: 'C', cn_source: 'tr55' },
    roof: { c: 95, c_source: 'tx', k: 4, k_source: 'kf', cn_cover: 'impervious', cn_group: 'D', cn_source: 'tr55' },
    walk: { c: 95, c_source: 'tx', k: 4, k_source: 'kf' } } };
t('v1.5: a cover may carry {cn_cover, cn_group, cn_source}; curveCovers gives {kind: {cover, group}} for those that do', () => {
  const p = tiny(); p.runoff = clone(RUNOFF_CN);
  const r = G.load(p);
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(r.pack.runoff, RUNOFF_CN);
  assert.deepStrictEqual(G.curveCovers(r.pack), { 'lawn-heavy': { cover: 'open-space-good', group: 'C' }, roof: { cover: 'impervious', group: 'D' } });
  assert.deepStrictEqual(G.runoffCovers(r.pack), { 'lawn-heavy': { c: 22, k: 20 }, roof: { c: 95, k: 4 }, walk: { c: 95, k: 4 } }, 'the rational table is untouched');
  assert.strictEqual(G.curveCovers(G.load(tiny()).pack), null, 'no section, no table');
  const q = tiny(); q.runoff = clone(RUNOFF);
  assert.deepStrictEqual(G.curveCovers(G.load(q).pack), {}, 'a section with no curve rows: an empty table, not null');
  assert.strictEqual(G.VERSION, 'v1.8');
});
t('v1.5: a broken curve row is refused at runoff.covers.<kind>[.field], after c and k', () => {
  const law = (fn) => { const p = tiny(); p.runoff = clone(RUNOFF_CN); fn(p); const r = G.load(p); assert.strictEqual(r.ok, false); return [r.law, r.at]; };
  const at = 'runoff.covers.lawn-heavy';
  assert.deepStrictEqual(law((p) => { delete p.runoff.covers['lawn-heavy'].cn_group; }), ['runoff-cover-bad', at]);
  assert.deepStrictEqual(law((p) => { p.runoff.covers['lawn-heavy'].cn = 74; }), ['runoff-cover-bad', at]);
  assert.deepStrictEqual(law((p) => { p.runoff.covers['lawn-heavy'].cn_cover = 'Open-Space'; }), ['runoff-cn-cover-bad', at + '.cn_cover']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers['lawn-heavy'].cn_cover = 74; }), ['runoff-cn-cover-bad', at + '.cn_cover']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers['lawn-heavy'].cn_group = 'C/D'; }), ['runoff-cn-group-bad', at + '.cn_group']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers['lawn-heavy'].cn_group = 'c'; }), ['runoff-cn-group-bad', at + '.cn_group']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers['lawn-heavy'].cn_source = 'nope'; }), ['runoff-source-unknown', at + '.cn_source']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers['lawn-heavy'].c = 101; p.runoff.covers['lawn-heavy'].cn_group = 'E'; }), ['runoff-c-bad', at + '.c'], 'c before the curve row');
});
// ---- v1.6: the optional frost section, how deep the ground freezes here (the Plat's foundations pass, FC4) ----
const FROST = { basis: 'posted', cite: 'Town of Tiny, design criteria table, frost line depth', depth_in: 42, read: '2026-12-01' };
t('v1.6: a pack may carry a frost section; it loads whole and frostDepth gives it; with none the depth is unread, null', () => {
  const p = tiny(); p.frost = clone(FROST);
  const r = G.load(p);
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.deepStrictEqual(r.pack.frost, FROST);
  assert.deepStrictEqual(G.frostDepth(r.pack), FROST);
  assert.strictEqual(G.frostDepth(G.load(tiny()).pack), null, 'no section: unread, never a default');
  assert.strictEqual(G.frostDepth(null), null);
  const none = tiny(); none.frost = Object.assign(clone(FROST), { depth_in: 0 });
  assert.strictEqual(G.frostDepth(G.load(none).pack).depth_in, 0, 'ground that never freezes is a depth, not a missing one');
});
t('v1.6: a broken frost section is refused at frost[.field], in key order, after every other law', () => {
  const law = (fn) => { const p = tiny(); p.frost = clone(FROST); fn(p); const r = G.load(p); assert.strictEqual(r.ok, false); return [r.law, r.at]; };
  assert.deepStrictEqual(law((p) => { p.frost = []; }), ['frost-bad', 'frost']);
  assert.deepStrictEqual(law((p) => { p.frost.depth_ft = 5; }), ['frost-bad', 'frost']);
  assert.deepStrictEqual(law((p) => { delete p.frost.cite; }), ['frost-bad', 'frost']);
  assert.deepStrictEqual(law((p) => { p.frost.basis = 'operator'; p.frost.cite = ''; }), ['frost-basis-bad', 'frost.basis']);
  assert.deepStrictEqual(law((p) => { p.frost.cite = ''; p.frost.depth_in = -1; }), ['frost-cite-bad', 'frost.cite']);
  for (const v of [-1, 1.5, '60', null, 241]) assert.deepStrictEqual(law((p) => { p.frost.depth_in = v; }), ['frost-depth-bad', 'frost.depth_in']);
  assert.deepStrictEqual(law((p) => { p.frost.read = '2026-02-30'; }), ['frost-read-bad', 'frost.read']);
  assert.deepStrictEqual(law((p) => { p.frost.depth_in = -1; p.runoff = []; }), ['runoff-bad', 'runoff']);
  const g = tiny(); g.frost = clone(FROST);
  Object.defineProperty(g.frost, 'depth_in', { get() { return 60; }, enumerable: true });
  assert.deepStrictEqual([G.load(g).law, G.load(g).at], ['frost-depth-bad', 'frost.depth_in'], 'a getter is no value');
});
// ---- v1.7: the optional rock section, which way the rock under the place runs (the Plat's bedrock pass BK1, RW7) ----
const ROCK = { basis: 'published', cite: 'Tiny quadrangle, bedrock map', dip: 67, read: '2026-12-18', strike: 30, toward: 'se' };
t('v1.7: a pack may carry a rock section; it loads whole and rockGrain gives it; with none the grain is unread, null', () => {
  const p = tiny(); p.rock = clone(ROCK);
  const r = G.load(p);
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.deepStrictEqual(r.pack.rock, ROCK);
  assert.deepStrictEqual(G.rockGrain(r.pack), ROCK);
  assert.strictEqual(G.rockGrain(G.load(tiny()).pack), null, 'no section: unread, never a default');
  assert.strictEqual(G.rockGrain(null), null);
});
t('v1.7: a broken rock section is refused at rock[.field], in key order, after every other law', () => {
  const law = (fn) => { const p = tiny(); p.rock = clone(ROCK); fn(p); const r = G.load(p); assert.strictEqual(r.ok, false); return [r.law, r.at]; };
  assert.deepStrictEqual(law((p) => { p.rock = []; }), ['rock-bad', 'rock']);
  assert.deepStrictEqual(law((p) => { p.rock.depth = 5; }), ['rock-bad', 'rock']);
  assert.deepStrictEqual(law((p) => { delete p.rock.cite; }), ['rock-bad', 'rock']);
  assert.deepStrictEqual(law((p) => { p.rock.basis = 'posted'; p.rock.cite = ''; }), ['rock-basis-bad', 'rock.basis']);
  assert.deepStrictEqual(law((p) => { p.rock.cite = ''; p.rock.dip = 91; }), ['rock-cite-bad', 'rock.cite']);
  for (const v of [-1, 1.5, '67', null, 91]) assert.deepStrictEqual(law((p) => { p.rock.dip = v; p.rock.read = ''; }), ['rock-dip-bad', 'rock.dip']);
  assert.deepStrictEqual(law((p) => { p.rock.read = '2026-02-30'; p.rock.strike = 180; }), ['rock-read-bad', 'rock.read']);
  for (const v of [-1, 1.5, '30', null, 180]) assert.deepStrictEqual(law((p) => { p.rock.strike = v; p.rock.toward = 'up'; }), ['rock-strike-bad', 'rock.strike']);
  for (const v of ['southeast', 'SE', '', 3, null]) assert.deepStrictEqual(law((p) => { p.rock.toward = v; }), ['rock-toward-bad', 'rock.toward']);
  assert.deepStrictEqual(law((p) => { p.rock.dip = -1; p.frost = []; }), ['frost-bad', 'frost']);
  const g = tiny(); g.rock = clone(ROCK);
  Object.defineProperty(g.rock, 'dip', { get() { return 67; }, enumerable: true });
  assert.deepStrictEqual([G.load(g).law, G.load(g).at], ['rock-dip-bad', 'rock.dip'], 'a getter is no value');
});
t('v1.7: layers fall across their strike: toward is the compass word nearest square to it, on either side, and no other', () => {
  const names = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
  const takes = (strike) => names.filter((toward) => { const p = tiny(); p.rock = Object.assign(clone(ROCK), { strike, toward }); return G.load(p).ok; });
  assert.deepStrictEqual(takes(0), ['e', 'w']);
  assert.deepStrictEqual(takes(22), ['e', 'w']);
  assert.deepStrictEqual(takes(23), ['se', 'nw']);
  assert.deepStrictEqual(takes(30), ['se', 'nw']);
  assert.deepStrictEqual(takes(90), ['n', 's']);
  assert.deepStrictEqual(takes(179), ['e', 'w']);
  for (let s = 0; s < 180; s++) assert.strictEqual(takes(s).length, 2, 'strike ' + s);
});
t('v1.7: the Maine pack (version 8) carries the published grain and thin lawn over rock: the same lawn in soil group D', () => {
  const r = G.load(MAINE);
  assert.strictEqual(r.pack.version, 10);
  assert.deepStrictEqual([r.pack.rock.strike, r.pack.rock.dip, r.pack.rock.toward, r.pack.rock.basis], [30, 67, 'se', 'published']);
  const cc = G.curveCovers(r.pack), rc = G.runoffCovers(r.pack);
  assert.deepStrictEqual(cc['lawn-thin'], { cover: cc['lawn-heavy'].cover, group: 'D' });
  assert.ok(rc['lawn-heavy'].c < rc['lawn-thin'].c && rc['lawn-thin'].c < rc.rock.c, 'thin soil sheds more than lawn and less than bare rock');
});
const STAGE = (day, swing, years) => ({ day, swing, years });
const TREES = { cite: 'Tiny woods, thirty springs', read: '2026-12-19', species: {
  ash: { name: 'ash', open: STAGE(1316, 50, 34), grown: STAGE(1532, 55, 34), turned: STAGE(2732, 43, 33), fallen: STAGE(2835, 50, 33) } } };
t('v1.8: a pack may say when its trees leaf out, turn and drop; it loads whole and treeDates gives it; with none nobody has read it, null', () => {
  const p = tiny(); p.trees = clone(TREES);
  const r = G.load(p);
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.deepStrictEqual(r.pack.trees, TREES);
  const got = G.treeDates(r.pack);
  assert.deepStrictEqual(got, TREES);
  got.species.ash.open.day = 1;
  assert.deepStrictEqual(r.pack.trees, TREES, 'the answer is the caller\'s own copy');
  assert.strictEqual(G.treeDates(G.load(tiny()).pack), null, 'no section: unread, never a date');
  assert.strictEqual(G.treeDates(null), null);
});
t('v1.8: a broken trees section is refused at its place, in the order its laws are written, after every other law', () => {
  const law = (fn) => { const p = tiny(); p.trees = clone(TREES); fn(p.trees, p); const r = G.load(p); assert.strictEqual(r.ok, false); return [r.law, r.at]; };
  assert.deepStrictEqual(law((y, p) => { p.trees = []; }), ['trees-bad', 'trees']);
  assert.deepStrictEqual(law((y) => { y.place = 'here'; y.cite = ''; }), ['trees-bad', 'trees']);
  assert.deepStrictEqual(law((y) => { y.cite = ''; y.read = ''; }), ['trees-cite-bad', 'trees.cite']);
  assert.deepStrictEqual(law((y) => { y.read = '2026-02-30'; y.species = {}; }), ['trees-read-bad', 'trees.read']);
  const many = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['t' + i, clone(TREES.species.ash)]));
  for (const v of [{}, [], null, 'ash', many(65)]) assert.deepStrictEqual(law((y) => { y.species = v; }), ['trees-species-bad', 'trees.species']);
  const p64 = tiny(); p64.trees = clone(TREES); p64.trees.species = many(64); assert.strictEqual(G.load(p64).ok, true);
  assert.deepStrictEqual(law((y) => { y.species = { Ash: y.species.ash }; }), ['trees-one-bad', 'trees.species.Ash']);
  assert.deepStrictEqual(law((y) => { delete y.species.ash.grown; y.species.ash.name = ''; }), ['trees-one-bad', 'trees.species.ash']);
  assert.deepStrictEqual(law((y) => { y.species.ash.bare = STAGE(1, 1, 1); }), ['trees-one-bad', 'trees.species.ash']);
  for (const v of ['', 3, 'a'.repeat(81)]) assert.deepStrictEqual(law((y) => { y.species.ash.name = v; y.species.ash.open = 5; }), ['trees-name-bad', 'trees.species.ash.name']);
  for (const v of [1316, null, [], { day: 1316 }]) assert.deepStrictEqual(law((y) => { y.species.ash.open = v; y.species.ash.grown.day = 0; }), ['trees-stage-bad', 'trees.species.ash.open']);
  for (const v of [9, 3661, 1.5, '1316', null]) assert.deepStrictEqual(law((y) => { y.species.ash.grown.day = v; y.species.ash.grown.swing = -1; }), ['trees-day-bad', 'trees.species.ash.grown.day']);
  for (const v of [-1, 0.5, 1001]) assert.deepStrictEqual(law((y) => { y.species.ash.turned.swing = v; y.species.ash.turned.years = 0; }), ['trees-swing-bad', 'trees.species.ash.turned.swing']);
  for (const v of [0, 1.5, 1001]) assert.deepStrictEqual(law((y) => { y.species.ash.fallen.years = v; y.species.ash.open.day = 2000; }), ['trees-years-bad', 'trees.species.ash.fallen.years']);
  assert.deepStrictEqual(law((y, p) => { y.cite = ''; p.rock = []; }), ['rock-bad', 'rock']);
  const g = tiny(); g.trees = clone(TREES);
  Object.defineProperty(g.trees.species.ash.open, 'day', { get() { return 1316; }, enumerable: true });
  assert.deepStrictEqual([G.load(g).law, G.load(g).at], ['trees-day-bad', 'trees.species.ash.open.day'], 'a getter is no value');
});
t('v1.8: the four stages come in their order going round the year from the buds opening, wherever the year is cut', () => {
  const takes = (...d) => { const p = tiny(); p.trees = clone(TREES); ['open', 'grown', 'turned', 'fallen'].forEach((k, i) => { p.trees.species.ash[k].day = d[i]; }); const r = G.load(p); return r.ok || r.law + ' ' + r.at; };
  assert.strictEqual(takes(1316, 1532, 2732, 2835), true);
  assert.strictEqual(takes(2700, 2900, 1000, 1200), true, 'a southern tree: open in September, down in May');
  assert.strictEqual(takes(10, 11, 12, 3659), true);
  for (const d of [[1316, 1316, 2732, 2835], [1316, 1200, 2732, 2835], [1316, 1532, 1500, 2835], [1316, 1532, 2835, 2732], [1316, 1532, 2732, 2732], [1316, 1532, 2732, 1316]])
    assert.strictEqual(takes(...d), 'trees-order-bad trees.species.ash', d.join());
});
t('v1.8: the Maine pack (version 10) carries eight trees as Harvard Forest watched them: red maple turns first, oak and beech last', () => {
  const r = G.load(MAINE), y = G.treeDates(r.pack).species, by = (k) => Object.keys(y).sort((a, b) => y[a][k].day - y[b][k].day);
  assert.strictEqual(r.pack.version, 10);
  assert.deepStrictEqual(Object.keys(y).sort(), ['aspen', 'beech', 'paper-birch', 'red-maple', 'red-oak', 'sugar-maple', 'white-ash', 'yellow-birch']);
  assert.deepStrictEqual(y['sugar-maple'], { name: 'sugar maple', open: STAGE(1215, 59, 34), grown: STAGE(1399, 63, 34), turned: STAGE(2809, 47, 33), fallen: STAGE(2930, 45, 33) });
  assert.strictEqual(by('turned')[0], 'red-maple');
  assert.deepStrictEqual(by('fallen').slice(-2).sort(), ['beech', 'red-oak']);
});
t('v1.6: the Maine pack says five feet, on the operator\'s word, dated', () => {
  const f = G.frostDepth(G.load(MAINE).pack);
  assert.deepStrictEqual([f.depth_in, f.basis, f.read], [60, 'stated', '2026-12-07']);
  assert.ok(/R301\.2/.test(f.cite) && /not yet read/.test(f.cite), 'the cite names the table a town fills in, and says it is unread');
});
t('v1.4: a broken runoff section is refused at runoff.<path>, in order, after every other law and the siting section', () => {
  const law = (fn) => { const p = tiny(); p.runoff = clone(RUNOFF); fn(p); const r = G.load(p); assert.strictEqual(r.ok, false); return [r.law, r.at]; };
  assert.deepStrictEqual(law((p) => { p.runoff = []; }), ['runoff-bad', 'runoff']);
  assert.deepStrictEqual(law((p) => { p.runoff.extra = 1; }), ['runoff-bad', 'runoff']);
  assert.deepStrictEqual(law((p) => { p.runoff.read = '2026-02-30'; }), ['runoff-read-bad', 'runoff.read']);
  assert.deepStrictEqual(law((p) => { p.runoff.sources = {}; }), ['runoff-sources-bad', 'runoff.sources']);
  assert.deepStrictEqual(law((p) => { p.runoff.sources.tx.cite = ''; }), ['runoff-source-bad', 'runoff.sources.tx']);
  assert.deepStrictEqual(law((p) => { p.runoff.sources.kf.read = '2026-12-02'; }), ['runoff-source-after-read', 'runoff.sources.kf']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers = {}; }), ['runoff-covers-bad', 'runoff.covers']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.Roof = p.runoff.covers.roof; }), ['runoff-cover-bad', 'runoff.covers.Roof']);
  assert.deepStrictEqual(law((p) => { delete p.runoff.covers.roof.k_source; }), ['runoff-cover-bad', 'runoff.covers.roof']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.roof.c = 101; }), ['runoff-c-bad', 'runoff.covers.roof.c']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.roof.c = 0.5; }), ['runoff-c-bad', 'runoff.covers.roof.c']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.roof.k = 0; }), ['runoff-k-bad', 'runoff.covers.roof.k']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.roof.k = 101; }), ['runoff-k-bad', 'runoff.covers.roof.k']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.roof.k_source = 'nope'; }), ['runoff-source-unknown', 'runoff.covers.roof.k_source']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.roof.c = true; }), ['runoff-c-bad', 'runoff.covers.roof.c']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.roof.c = 101; p.words.banner = ''; }), ['word-bad', 'words.banner']);
  assert.deepStrictEqual(law((p) => { p.runoff.covers.roof.c = 101; p.siting = []; }), ['siting-bad', 'siting']);
  const g = tiny(); g.runoff = clone(RUNOFF);
  Object.defineProperty(g.runoff.covers.roof, 'c', { get() { return 95; }, enumerable: true });
  assert.deepStrictEqual([G.load(g).law, G.load(g).at], ['runoff-c-bad', 'runoff.covers.roof.c'], 'a getter is no value');
});
t('v1.4: the Maine pack carries sourced covers: lawns at TxDOT\'s average slope, impervious ground at 0.95', () => {
  const r = G.load(MAINE);
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(G.runoffCovers(r.pack), { asphalt: { c: 95, k: 4 }, 'bare-sandy': { c: 20, k: 10 },
    concrete: { c: 95, k: 4 }, 'lawn-heavy': { c: 22, k: 20 }, 'lawn-sandy': { c: 15, k: 20 }, 'lawn-thin': { c: 27, k: 20 }, roof: { c: 95, k: 4 },
    rock: { c: 95, k: 4 }, walk: { c: 95, k: 4 } });
  assert.strictEqual(r.pack.runoff.covers.roof.k_source, 'kirpich-impervious-pencil', 'the roof\'s factor says it is a pencil');
});
t('pack v6: surface rock is a cover, impervious, and both its factors say they are pencils', () => {
  const r = G.load(MAINE);
  assert.ok(r.ok, JSON.stringify(r));
  const rock = r.pack.runoff.covers.rock;
  assert.strictEqual(r.pack.version, 10);
  assert.strictEqual(rock.c_source, 'rock-as-impervious-pencil');
  assert.strictEqual(rock.k_source, 'kirpich-impervious-pencil');
  assert.deepStrictEqual(G.curveCovers(r.pack).rock, { cover: 'impervious', group: 'C' });
  assert.ok(/pencil/.test(r.pack.runoff.sources['rock-as-impervious-pencil'].cite));
});
t('version', () => { assert.strictEqual(G.VERSION, 'v1.8'); });

process.stdout.write(`test_place-pack: ${pass} passed, ${fail} failed\n`);
process.exitCode = fail ? 1 : 0;
