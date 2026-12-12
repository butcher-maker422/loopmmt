#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_plat-recipe — the plat-recipe gift's battery. Node's assert, child_process, fs, os, path and vm only.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const vm = require('vm');

const FILE = path.join(__dirname, 'plat-recipe.js');
const G = require(FILE);
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; process.stdout.write(`FAIL ${name}: ${e.message}\n`); } }
const clone = (v) => JSON.parse(JSON.stringify(v));
const one = (v) => [{ when: {}, value: v }];

// A small pack inline, shaped as place-pack loads one: a shore district by use and water, an inland district, and a
// district under the preset's name so the presets resolve.
const PACK = {
  pack: 'tiny', version: 1, law_read: '2026-11-20', latitude_band: [4300, 4700],
  sources: { s1: { cite: 'Rule 1', amended: '2015-01-26' } },
  districts: {
    shore: { name: 'Shore', kind: 'shoreland', frontage_on: 'shore', source: 's1', rules: {
      lot_area_sqft: [{ when: { use: 'residential', water: 'tidal' }, value: 30000 },
        { when: { use: 'residential', water: 'nontidal' }, value: 40000 }, { when: {}, value: 60000 }],
      frontage_ft: [{ when: { use: 'residential' }, value: 200 }, { when: {}, value: 300 }],
      setback_ft: [{ when: { shore: 'gpa' }, value: 100 }, { when: { shore: 'other' }, value: 75 }],
      side_ft: one(10), rear_ft: one(20), height_ft: one(35), cover_pct: one(20) } },
    'cumberland-rr1': { name: 'RR1', kind: 'inland', frontage_on: 'road', source: 's1', rules: {
      lot_area_sqft: one(174240), frontage_ft: one(200), setback_ft: one(50), side_ft: one(30), rear_ft: one(75), height_ft: one('unread'), cover_pct: one(null) } },
  },
  board: { undue_hardship: ['A', 'B', 'C', 'D'], general_share: '1/2', practical_difficulty: false },
  words: {},
};
const TODAY = '2026-11-20';
const lawOf = (r) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); return r.law; };
const card = (recipe, today) => G.card(PACK, recipe, today === undefined ? TODAY : today);

// ---- presets and resolution ----
t('an empty recipe resolves to the presets, the start today', () => {
  const r = card({});
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.recipe, { calendar: [['Spring', 93], ['Summer', 93], ['Fall', 90], ['Winter', 89]],
    district: 'cumberland-rr1', latitude: 4500, light: { preset: 'maine' }, relief: 'rolling', rules: {}, seed: 'first light',
    size: { area: '4', unit: 'acre' }, start: '2026-11-20', use: 'residential' });
  assert.strictEqual(r.year, 365);
  assert.strictEqual(r.seed, G.seedOf('first light'));
});
t('an omitted recipe is the empty recipe', () => assert.deepStrictEqual(G.card(PACK, undefined, TODAY), card({})));
t('the presets\' seasons make a 365-day year', () => assert.strictEqual(G.PRESET.calendar.reduce((s, L) => s + L[1], 0), 365));
t('a given field wins over its preset; the rest stay', () => {
  const r = card({ district: 'shore', start: '2030-03-20', seed: 'Brook' });
  assert.deepStrictEqual([r.recipe.district, r.recipe.start, r.recipe.seed, r.recipe.latitude], ['shore', '2030-03-20', 'brook', 4500]);
});
t('the caller\'s recipe and pack are untouched', () => {
  const rec = { rules: { height_ft: 30 }, calendar: [['Summer', 1]] }, s = JSON.stringify(rec), p = JSON.stringify(PACK);
  card(rec); assert.strictEqual(JSON.stringify(rec), s); assert.strictEqual(JSON.stringify(PACK), p);
});
t('determinism: the same card gives the same answer', () =>
  assert.strictEqual(G.canonical(card({ seed: 'x' })), G.canonical(card(clone({ seed: 'x' })))));

// ---- each field's laws ----
t('pack-bad: no districts, no band', () => {
  assert.strictEqual(lawOf(G.card({}, {}, TODAY)), 'pack-bad');
  assert.strictEqual(lawOf(G.card({ districts: {}, latitude_band: [1] }, {}, TODAY)), 'pack-bad');
  // kills: the band read with a hole-skipping every(), so a sparse band passes (massing-store read 1 F3's class)
  const holey = JSON.parse(JSON.stringify(PACK)); delete holey.latitude_band[1];
  assert.strictEqual(lawOf(G.card(holey, {}, TODAY)), 'pack-bad');
});
t('recipe-not-object and recipe-keys', () => {
  assert.strictEqual(lawOf(card([])), 'recipe-not-object');
  const r = card({ zone: 'x' }); assert.strictEqual(r.law, 'recipe-keys'); assert.strictEqual(r.at, 'zone');
});
t('size: exact bounds, a quarter acre and 100 acres both legal', () => {
  assert.strictEqual(card({ size: { area: '1/4', unit: 'acre' } }).ok, true);
  assert.strictEqual(card({ size: { area: '100', unit: 'acre' } }).ok, true);
  assert.strictEqual(lawOf(card({ size: { area: '24/100', unit: 'acre' } })), 'size-out-of-range');
  assert.strictEqual(lawOf(card({ size: { area: '100001/1000', unit: 'acre' } })), 'size-out-of-range');
});
t('size: square metres, exactly at the quarter acre (316160658/312500 m2)', () => {
  assert.strictEqual(card({ size: { area: '158080329/156250', unit: 'm2' } }).ok, true);
  assert.strictEqual(lawOf(card({ size: { area: '1011', unit: 'm2' } })), 'size-out-of-range');
});
t('size-bad: shape, unit, a decimal, zero, a sign', () => {
  for (const s of [null, { area: '1' }, { area: '1', unit: 'ha' }, { area: '0.5', unit: 'acre' }, { area: '0', unit: 'acre' },
    { area: '-1', unit: 'acre' }, { area: 1, unit: 'acre' }, { area: '01', unit: 'acre' }, { area: '1', unit: 'acre', x: 1 }]) {
    assert.strictEqual(lawOf(card({ size: s })), 'size-bad', JSON.stringify(s));
  }
});
t('district-unknown and use-bad', () => {
  assert.strictEqual(lawOf(card({ district: 'nope' })), 'district-unknown');
  assert.strictEqual(lawOf(card({ district: 7 })), 'district-unknown');
  assert.strictEqual(lawOf(card({ use: 'farm' })), 'use-bad');
});
t('calendar: any word of the four seasons is legal', () => {
  assert.strictEqual(card({ calendar: [['Summer', 1]] }).year, 1);
  assert.strictEqual(card({ calendar: [['Summer', 30], ['Winter', 30]] }).year, 60);
  assert.strictEqual(card({ calendar: Array(12).fill(['Fall', 1000]) }).year, 12000);
});
t('calendar-bad: empty, too long, an unknown season, a zero or over-long season, a wrong shape', () => {
  for (const c of [[], Array(13).fill(['Fall', 1]), [['Autumn', 9]], [['Fall', 0]], [['Fall', 1001]], [['Fall']], [['Fall', 1.5]], 'SSFW']) {
    assert.strictEqual(lawOf(card({ calendar: c })), 'calendar-bad', JSON.stringify(c));
  }
});
t('light: presets, and day plus night making 1,440 minutes (Call 3: a fixed day)', () => {
  for (const l of [{ preset: 'maine' }, { preset: '12/12' }, { day: 1440, night: 0 }, { day: 0, night: 1440 }, { day: 900, night: 540 }]) {
    assert.strictEqual(card({ light: l }).ok, true, JSON.stringify(l));
  }
  for (const l of [{ preset: 'mars' }, { preset: 'maine', day: 1 }, { day: 700, night: 700 }, { day: -1, night: 1441 }, { day: 720 }, 'maine']) {
    assert.strictEqual(lawOf(card({ light: l })), 'light-bad', JSON.stringify(l));
  }
});
t('latitude: inside the pack\'s band, the band\'s ends included', () => {
  assert.strictEqual(card({ latitude: 4300 }).ok, true); assert.strictEqual(card({ latitude: 4700 }).ok, true);
  assert.strictEqual(lawOf(card({ latitude: 4299 })), 'latitude-outside-band');
  assert.strictEqual(lawOf(card({ latitude: 45.5 })), 'latitude-bad');
});
t('start: a calendar date, or now with today given', () => {
  assert.strictEqual(card({ start: '2024-02-29' }).recipe.start, '2024-02-29');
  assert.strictEqual(lawOf(card({ start: '2023-02-29' })), 'start-bad');
  assert.strictEqual(lawOf(card({ start: 'tomorrow' })), 'start-bad');
  assert.strictEqual(lawOf(G.card(PACK, {}, undefined)), 'start-needs-today');
  assert.strictEqual(lawOf(G.card(PACK, {}, '2026-13-01')), 'today-bad');
  assert.strictEqual(G.card(PACK, { start: '2001-01-01' }, undefined).ok, true);   // a dated start needs no today
});
t('rules: the player may tighten a rule; the number is kept', () => {
  const r = card({ district: 'shore', rules: { lot_area_sqft: 40000, frontage_ft: 250, setback_ft: 100, height_ft: 30, cover_pct: 10 } });
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.recipe.rules, { lot_area_sqft: 40000, frontage_ft: 250, setback_ft: 100, height_ft: 30, cover_pct: 10 });
});
t('rules: loosening past the pack is a variance, the board\'s to decide', () => {
  const v = (rules) => { const r = card({ district: 'shore', rules }); return r.ok ? 'ok' : r.law + ' ' + r.at; };
  assert.strictEqual(v({ lot_area_sqft: 39999 }), 'variance-needed rules.lot_area_sqft');   // nontidal land would need 40,000
  assert.strictEqual(v({ setback_ft: 99 }), 'variance-needed rules.setback_ft');             // a GPA pond needs 100
  assert.strictEqual(v({ height_ft: 36 }), 'variance-needed rules.height_ft');
  assert.strictEqual(v({ cover_pct: 21 }), 'variance-needed rules.cover_pct');
});
t('rules: the strictest row for the lot\'s use, whatever the land turns out to be', () => {
  const r = (use, n) => card({ district: 'shore', use, rules: { lot_area_sqft: n } });
  assert.strictEqual(r('nonresidential', 59999).law, 'variance-needed');
  assert.strictEqual(r('nonresidential', 60000).ok, true);
  assert.strictEqual(r('residential', 40000).ok, true);
});
t('rules: an unread rule or one the law leaves open takes any number', () => {
  assert.strictEqual(card({ rules: { height_ft: 0, cover_pct: 100 } }).ok, true);
});
t('rules-bad: an unknown rule, a negative or fractional number, cover past 100', () => {
  for (const rules of [{ lot_size: 1 }, { height_ft: -1 }, { height_ft: 2.5 }, { cover_pct: 101 }, []]) {
    assert.strictEqual(lawOf(card({ district: 'shore', rules })), 'rules-bad', JSON.stringify(rules));
  }
});
t('pack-bad inside a district\'s rule', () => {
  const p = clone(PACK); p.districts.shore.rules.height_ft = [{ when: {}, value: 'tall' }];
  assert.strictEqual(lawOf(G.card(p, { district: 'shore', rules: { height_ft: 1 } }, TODAY)), 'pack-bad');
});
t('the first law wins, in the card\'s order', () => {
  assert.strictEqual(lawOf(card({ size: null, district: 'nope', seed: '!' })), 'size-bad');
  assert.strictEqual(lawOf(card({ calendar: [], light: null })), 'calendar-bad');
  assert.strictEqual(lawOf(card({ latitude: 1, start: 'x' })), 'latitude-outside-band');
});

// ---- the seed word ----
t('seed words normalise: trimmed, spaces collapsed, lower case', () => {
  assert.strictEqual(G.normalWord('  First   Light '), 'first light');
  assert.strictEqual(G.seedOf('  First   Light '), G.seedOf('first light'));
});
t('the seed is FNV-1a 32: its published check values', () => {
  assert.strictEqual(G.seedOf('a'), 0xe40c292c);
  assert.strictEqual(G.seedOf('foobar'), 0xbf9cf968);
});
t('seed-bad: empty, too long, outside the alphabet', () => {
  for (const s of ['', '   ', 'x'.repeat(41), 'café', 'semi;colon', 7]) assert.strictEqual(lawOf(card({ seed: s })), 'seed-bad', String(s));
  assert.strictEqual(card({ seed: "o'brien-41 farm" }).ok, true);
});

// ---- the season ----
t('season: the lot-day modulo the word\'s length', () => {
  const C = G.PRESET.calendar;
  assert.deepStrictEqual([0, 92, 93, 185, 186, 275, 276, 364, 365, 365 * 7 + 100].map((d) => G.season(C, d)),
    ['Spring', 'Spring', 'Summer', 'Summer', 'Fall', 'Fall', 'Winter', 'Winter', 'Spring', 'Summer']);
  assert.strictEqual(G.season([['Summer', 1]], 999999), 'Summer');
  assert.strictEqual(G.season(C, -1), null);
});

// ---- covenant, CLI ----
t('the module half reads no clock, randomness, network or file', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  const lib = src.slice(0, src.indexOf('// ---- CLI'));
  for (const w of [/\bDate\b/, /Math\.random/, /require\(/, /process\./, /setTimeout/]) assert.ok(!w.test(lib), String(w));
});
t('the printed edge is in the header and --help', () => {
  const src = fs.readFileSync(FILE, 'utf8').replace(/\n\/\/ /g, ' ');
  assert.ok(src.includes('it does NOT draw the land, light the lot, keep time, judge a lot\'s zoning, decide a variance'));
});
t('the browser attach', () => {
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(FILE, 'utf8'), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['plat-recipe'].card, 'function');
});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plat-recipe-'));
const W = (n, v) => { const p = path.join(tmp, n); fs.writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); return p; };
const run = (...a) => spawnSync(process.execPath, [FILE, ...a], { encoding: 'utf8' });
t('CLI card prints the canonical answer', () => {
  const r = run('card', W('c.json', { pack: PACK, recipe: {}, today: TODAY }));
  assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, G.canonical(card({})) + '\n');
});
t('CLI season and seed', () => {
  assert.strictEqual(run('season', W('c.json', { pack: PACK, recipe: {}, today: TODAY }), '93').stdout, 'Summer\n');
  assert.strictEqual(run('seed', 'First Light').stdout, G.seedOf('first light') + '\n');
});
t('CLI refusals: exit 3 with one JSON line', () => {
  let r = run('card', W('b.json', { pack: PACK, recipe: { district: 'nope' }, today: TODAY }));
  assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).law, 'district-unknown');
  r = run('card', W('u.json', '{')); assert.strictEqual(JSON.parse(r.stderr).law, 'card-unreadable');
  r = run('card', W('n.json', { recipe: {} })); assert.strictEqual(JSON.parse(r.stderr).law, 'card-bad');
  r = run('seed', '!!'); assert.strictEqual(r.status, 3);
});
t('CLI usage exits 2; --help exits 0', () => {
  assert.strictEqual(run().status, 2); assert.strictEqual(run('season', 'x').status, 2); assert.strictEqual(run('bake', 'x').status, 2);
  assert.strictEqual(run('--help').status, 0);
});
t('CLI: the largest card\'s answer through a pipe, whole', () => {
  const p = clone(PACK);
  const r = run('card', W('big.json', { pack: p, recipe: { calendar: Array(12).fill(['Winter', 1000]) }, today: TODAY }));
  const want = G.canonical(G.card(p, { calendar: Array(12).fill(['Winter', 1000]) }, TODAY)) + '\n';
  assert.strictEqual(r.stdout, want);
  const piped = spawnSync('bash', ['-c', `"${process.execPath}" "${FILE}" card "${path.join(tmp, 'big.json')}" | cat`], { encoding: 'utf8' });
  assert.strictEqual(piped.stdout, want);
});

// ---- Outside Read the-plat-plat-recipe/1 (Codex, 20 Nov 2026): the reader's fixtures, inline ----
const READ1 = {"F1-law-order":{"pack":{"pack":"review-fixture","version":1,"law_read":"2026-11-20","latitude_band":[4000,5000],"sources":{"fixture":{"cite":"Synthetic review fixture; no legal claim","amended":"2026-11-01"}},"districts":{"cumberland-rr1":{"name":"Review district","kind":"inland","frontage_on":"road","source":"fixture","rules":{"lot_area_sqft":[{"when":{},"value":20000}],"frontage_ft":[{"when":{},"value":100}],"setback_ft":[{"when":{},"value":75}],"height_ft":[{"when":{},"value":35}],"cover_pct":[{"when":{},"value":20}],"side_ft":[{"when":{},"value":"unread"}],"rear_ft":[{"when":{},"value":"unread"}]}}},"board":{"undue_hardship":["A","B","C","D"],"general_share":"1/2","practical_difficulty":true},"words":{"banner":"banner","board":"board","cant-tell":"cant-tell","conforms":"conforms","cover":"cover","district":"district","fails":"fails","frontage":"frontage","height":"height","lot-area":"lot-area","setback":"setback","variance":"variance"}},"recipe":{"start":"2026-11-20","rules":{"frontage_ft":0,"height_ft":-1}},"_note":"the reader fixture with place-pack v1.1 side and rear rules added (unread) so it reaches the law it tests"},"F2-malformed-pack-earlier-size":{"pack":{"pack":"review-fixture","version":1,"law_read":"2026-11-20","latitude_band":[4000,5000],"sources":{"fixture":{"cite":"Synthetic review fixture; no legal claim","amended":"2026-11-01"}},"districts":{"cumberland-rr1":{"name":"Review district","kind":"inland","frontage_on":"road","source":"fixture","rules":{"lot_area_sqft":[{"when":{},"value":20000}],"frontage_ft":[null],"setback_ft":[{"when":{},"value":75}],"height_ft":[{"when":{},"value":35}],"cover_pct":[{"when":{},"value":20}],"side_ft":[{"when":{},"value":"unread"}],"rear_ft":[{"when":{},"value":"unread"}]}}},"board":{"undue_hardship":["A","B","C","D"],"general_share":"1/2","practical_difficulty":true},"words":{"banner":"banner","board":"board","cant-tell":"cant-tell","conforms":"conforms","cover":"cover","district":"district","fails":"fails","frontage":"frontage","height":"height","lot-area":"lot-area","setback":"setback","variance":"variance"}},"recipe":{"start":"2026-11-20","size":null,"rules":{"frontage_ft":100}},"_note":"the reader fixture with place-pack v1.1 side and rear rules added (unread) so it reaches the law it tests"},"F2-malformed-pack-omitted-rule":{"pack":{"pack":"review-fixture","version":1,"law_read":"2026-11-20","latitude_band":[4000,5000],"sources":{"fixture":{"cite":"Synthetic review fixture; no legal claim","amended":"2026-11-01"}},"districts":{"cumberland-rr1":{"name":"Review district","kind":"inland","frontage_on":"road","source":"fixture","rules":{"lot_area_sqft":[{"when":{},"value":20000}],"frontage_ft":[null],"setback_ft":[{"when":{},"value":75}],"height_ft":[{"when":{},"value":35}],"cover_pct":[{"when":{},"value":20}],"side_ft":[{"when":{},"value":"unread"}],"rear_ft":[{"when":{},"value":"unread"}]}}},"board":{"undue_hardship":["A","B","C","D"],"general_share":"1/2","practical_difficulty":true},"words":{"banner":"banner","board":"board","cant-tell":"cant-tell","conforms":"conforms","cover":"cover","district":"district","fails":"fails","frontage":"frontage","height":"height","lot-area":"lot-area","setback":"setback","variance":"variance"}},"recipe":{"start":"2026-11-20"},"_note":"the reader fixture with place-pack v1.1 side and rear rules added (unread) so it reaches the law it tests"},"F3-oracle-missing-value":{"pack":{"pack":"review-fixture","version":1,"law_read":"2026-11-20","latitude_band":[4000,5000],"sources":{"fixture":{"cite":"Synthetic review fixture; no legal claim","amended":"2026-11-01"}},"districts":{"cumberland-rr1":{"name":"Review district","kind":"inland","frontage_on":"road","source":"fixture","rules":{"lot_area_sqft":[{"when":{},"value":20000}],"frontage_ft":[{"when":{}}],"setback_ft":[{"when":{},"value":75}],"height_ft":[{"when":{},"value":35}],"cover_pct":[{"when":{},"value":20}],"side_ft":[{"when":{},"value":"unread"}],"rear_ft":[{"when":{},"value":"unread"}]}}},"board":{"undue_hardship":["A","B","C","D"],"general_share":"1/2","practical_difficulty":true},"words":{"banner":"banner","board":"board","cant-tell":"cant-tell","conforms":"conforms","cover":"cover","district":"district","fails":"fails","frontage":"frontage","height":"height","lot-area":"lot-area","setback":"setback","variance":"variance"}},"recipe":{"start":"2026-11-20","rules":{"frontage_ft":0}},"_note":"the reader fixture with place-pack v1.1 side and rear rules added (unread) so it reaches the law it tests"}};
const rd = (n) => { const k = READ1[n]; return G.card(k.pack, k.recipe, k.today); };
t('read 1 #1: rules-bad for the whole rules object before any variance', () => {
  const r = rd('F1-law-order'); assert.deepStrictEqual([r.law, r.at], ['rules-bad', 'rules.height_ft']);
});
t('read 1 #2: a malformed rule refuses the card first, used or not', () => {
  assert.strictEqual(rd('F2-malformed-pack-omitted-rule').law, 'pack-bad');
  assert.strictEqual(rd('F2-malformed-pack-earlier-size').law, 'pack-bad');
});
t('read 1 #3: a row with no value is malformed, not open', () => assert.strictEqual(rd('F3-oracle-missing-value').law, 'pack-bad'));

// kills: a closed key set compared as one joined string, so a key holding a comma passes as two (size, light)
t('a key holding a comma is not two keys: size and light, with the two inherited', () => {
  const size = Object.assign(Object.create({ area: '4', unit: 'acre' }), { 'area,unit': 0 });
  assert.strictEqual(lawOf(card({ size })), 'size-bad');
  const light = Object.assign(Object.create({ day: 720, night: 720 }), { 'day,night': 0 });
  assert.strictEqual(lawOf(card({ light })), 'light-bad');
});

t('the reader runs no caller code: a getter at any judged place fails that place\'s own law and field, in the same order', () => {
  let ran = 0;
  const def = (o, k, v) => { Object.defineProperty(o, k, { get() { ran++; return v; }, enumerable: true }); return o; };
  const why = (r) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); return [r.law, r.at]; };
  const P = () => clone(PACK);
  // the pack: districts, the band, every district's rules and rows (a row is judged when the floor reaches it)
  assert.deepStrictEqual(why(G.card(def(P(), 'districts', P().districts), {}, TODAY)), ['pack-bad', '']);
  assert.deepStrictEqual(why(G.card(def(P(), 'latitude_band', [4300, 4700]), {}, TODAY)), ['pack-bad', '']);
  let p = P(); def(p.latitude_band, '1', 4700); assert.deepStrictEqual(why(G.card(p, {}, TODAY)), ['pack-bad', '']);
  p = P(); def(p.districts, 'shore', P().districts.shore); assert.deepStrictEqual(why(G.card(p, {}, TODAY)), ['pack-bad', 'districts.shore']);
  p = P(); def(p.districts.shore, 'rules', P().districts.shore.rules); assert.deepStrictEqual(why(G.card(p, {}, TODAY)), ['pack-bad', 'districts.shore']);
  p = P(); def(p.districts.shore.rules, 'side_ft', one(10)); assert.deepStrictEqual(why(G.card(p, {}, TODAY)), ['pack-bad', 'districts.shore.rules.side_ft']);
  p = P(); def(p.districts.shore.rules.side_ft, '0', { when: {}, value: 10 }); assert.deepStrictEqual(why(G.card(p, {}, TODAY)), ['pack-bad', 'districts.shore.rules.side_ft']);
  p = P(); def(p.districts.shore.rules.side_ft[0], 'value', 10); assert.deepStrictEqual(why(G.card(p, {}, TODAY)), ['pack-bad', 'districts.shore.rules.side_ft']);
  p = P(); def(p.districts.shore.rules.frontage_ft[0].when, 'use', 'residential'); assert.deepStrictEqual(why(G.card(p, {}, TODAY)), ['pack-bad', 'districts.shore.rules.frontage_ft']);
  const symd = P(); symd.districts[Symbol('d')] = {}; assert.deepStrictEqual(why(G.card(symd, {}, TODAY)), ['pack-bad', '']);
  // a row after every combination's match is never judged, as before (the floor reads first match first)
  p = P(); p.districts.shore.rules.side_ft.push({ when: {} }); assert.strictEqual(G.card(p, {}, TODAY).ok, true);
  p = P(); def(p.districts.shore.rules.side_ft, '1', { when: {} }); p.districts.shore.rules.side_ft.length; assert.strictEqual(G.card(p, {}, TODAY).ok, true);
  // the recipe: closed keys (a hidden or symbol key is a stray), every field by descriptor at its own law
  const hid = {}; Object.defineProperty(hid, 'extra', { value: 1, enumerable: false });
  assert.deepStrictEqual(why(card(hid)), ['recipe-keys', 'extra']);
  const sym = {}; sym[Symbol('s')] = 1; assert.deepStrictEqual(why(card(sym)), ['recipe-keys', '']);
  assert.deepStrictEqual(why(card({ zz: 1, aa: 2 })), ['recipe-keys', 'zz']);   // the first stray as written, as before
  const field = (k, v, law, at) => assert.deepStrictEqual(why(card(def({}, k, v))), [law, at]);
  field('size', { area: '4', unit: 'acre' }, 'size-bad', 'size');
  field('district', 'cumberland-rr1', 'district-unknown', 'district');
  field('use', 'residential', 'use-bad', 'use');
  field('calendar', [['Spring', 365]], 'calendar-bad', 'calendar');
  field('light', { preset: 'maine' }, 'light-bad', 'light');
  field('latitude', 4500, 'latitude-bad', 'latitude');
  field('start', '2026-01-01', 'start-bad', 'start');
  field('rules', {}, 'rules-bad', 'rules');
  field('seed', 'first light', 'seed-bad', 'seed');
  field('relief', 'rolling', 'relief-bad', 'relief');
  assert.deepStrictEqual(why(card({ size: def({ unit: 'acre' }, 'area', '4') })), ['size-bad', 'size.area']);
  assert.deepStrictEqual(why(card({ size: def({ area: '4' }, 'unit', 'acre') })), ['size-bad', 'size']);
  assert.deepStrictEqual(why(card({ calendar: def([['Spring', 365]], '0', ['Spring', 365]) })), ['calendar-bad', 'calendar[0]']);
  const cal = [['Spring', 365]]; def(cal[0], '1', 365); assert.deepStrictEqual(why(card({ calendar: cal })), ['calendar-bad', 'calendar[0]']);
  assert.deepStrictEqual(why(card({ light: def({}, 'preset', 'maine') })), ['light-bad', 'light']);
  assert.deepStrictEqual(why(card({ light: def({ night: 720 }, 'day', 720) })), ['light-bad', 'light']);
  const lh = { preset: 'maine' }; Object.defineProperty(lh, 'x', { value: 1, enumerable: false });
  assert.deepStrictEqual(why(card({ light: lh })), ['light-bad', 'light']);
  assert.deepStrictEqual(why(card({ rules: def({}, 'side_ft', 40) })), ['rules-bad', 'rules.side_ft']);
  // the answer is built from the snapshots: a caller's iterator or map on the calendar is never called
  const c2 = [['Spring', 200], ['Fall', 165]];
  c2.map = () => { ran++; return [['Winter', 1]]; };
  c2[Symbol.iterator] = function* () { ran++; yield ['Winter', 1]; };
  const ok = card({ calendar: c2 });
  assert.strictEqual(ok.ok, true);
  assert.deepStrictEqual([ok.recipe.calendar, ok.year], [[['Spring', 200], ['Fall', 165]], 365]);
  // season() reads the calendar by index, never through its iterator
  assert.strictEqual(G.season(c2, 210), 'Fall');
  assert.strictEqual(G.season(def([['Spring', 1]], '0', ['Spring', 1]), 0), null);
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


// v1.3 (D10): the relief is a named stop; the grain is the stops file's, never the card's
t('relief: the preset is rolling, a named stop is kept, the answer is a fixed point', () => {
  const a = card({});
  assert.strictEqual(a.ok, true);
  assert.strictEqual(a.recipe.relief, 'rolling');
  for (const stop of ['gentle', 'rolling', 'hilly', 'rugged']) {
    const r = card({ relief: stop });
    assert.strictEqual(r.recipe.relief, stop);
    assert.strictEqual(G.canonical(G.card(PACK, r.recipe, TODAY)), G.canonical(r));
  }
  assert.deepStrictEqual(G.RELIEF, ['gentle', 'rolling', 'hilly', 'rugged']);
  assert.strictEqual(G.PRESET.relief, 'rolling');
});
t('relief-bad: any word but a stop, any non-string, and it answers last', () => {
  for (const v of ['steep', 'Rolling', '', ' rolling', 36, null, ['rolling'], { stop: 'hilly' }]) assert.strictEqual(lawOf(card({ relief: v })), 'relief-bad', JSON.stringify(v));
  assert.strictEqual(lawOf(card({ relief: 'steep', seed: '' })), 'seed-bad');
  assert.strictEqual(lawOf(card({ relief: 'steep', size: { area: '0', unit: 'acre' } })), 'size-bad');
});

fs.rmSync(tmp, { recursive: true, force: true });
process.stdout.write(`test_plat-recipe: ${pass} passed, ${fail} failed\n`);
process.exitCode = fail ? 1 : 0;
