#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_phone-canon.js — the battery for the phone-canon gift (its spec clauses S1–S8), written red first. Each case
// names the behaviour. Known-bad cases come from real defects, with fictional numbers (555-01xx) in the shapes a
// real contacts import brought: every typed format, the +1 / no-+1 pair a duplicate finder could not match, and
// the NBSP and other copy-paste spaces a contacts connector has to strip.
'use strict';
const assert = require('assert');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');

const FILE = path.join(__dirname, 'phone-canon.js');
const G = require(FILE);
let n = 0;
function t(name, fn) { fn(); n += 1; }

const ok = (raw) => { const a = G.canon(raw); assert.strictEqual(a.ok, true, raw + ' -> ' + JSON.stringify(a)); return a; };
const no = (raw, reason) => { const a = G.canon(raw); assert.deepStrictEqual(a, { ok: false, reason }, JSON.stringify(raw)); };

// ── S2 NANP, from the operator's screenshot ──────────────────────────────────────────────────────────────────────
t('every format in the operator\'s import canonicalizes to one E.164 form', () => {
  const cases = {
    '(207) 555-0134': '+12075550134', '207 555 0172': '+12075550172', '+12075550148': '+12075550148',
    '2075550186': '+12075550186', '+1 (207) 555-0119': '+12075550119', '+14135550163': '+14135550163',
    '(305) 555-0157': '+13055550157', '1-207-555-0125': '+12075550125', '207.555.0125': '+12075550125',
  };
  for (const [raw, e164] of Object.entries(cases)) assert.strictEqual(ok(raw).e164, e164, raw);
});
t('a US number displays as (207) 555-0134', () => {
  assert.strictEqual(ok('+12075550134').display, '(207) 555-0134');
  assert.strictEqual(ok('2075550186').display, '(207) 555-0186');
  assert.strictEqual(ok('+12075550134').kind, 'nanp');
});
t('the +1 and no-+1 spellings of one number share one key (the duplicate-finder defect)', () => {
  assert.strictEqual(G.key('+1 (207) 555-0119'), G.key('(207) 555-0119'));
  assert.strictEqual(G.key('+1 (207) 555-0119'), '12075550119');
});
t('NBSP and other unicode spaces are separators (the contacts-connector mojibake)', () => {
  assert.strictEqual(ok('(207) 555-0134').e164, '+12075550134');
  assert.strictEqual(ok('207 555 0134').e164, '+12075550134');
});

// ── S3 international ─────────────────────────────────────────────────────────────────────────────────────────────
t('a + number of another country keeps its digits and displays ungrouped', () => {
  const a = ok('+44 20 7946 0958');
  assert.deepStrictEqual([a.e164, a.kind, a.display], ['+442079460958', 'intl', '+442079460958']);
});
t('a + number on a country code no country holds is refused by name, and keeps the key it had (v1.1)', () => {
  no('+999 1234 5678', 'unassigned-code');
  no('+0 1234 5678', 'unassigned-code');
  assert.strictEqual(G.key('+999 1234 5678'), '99912345678');
  assert.strictEqual(G.key('+99912345678;ext=12'), '99912345678;ext=12');
  assert.strictEqual(G.display('+999 1234 5678'), '+999 1234 5678');
  assert.strictEqual(G.REASONS[G.REASONS.length - 1], 'unassigned-code');
});
t('a +1 number that is not a valid NANP number is refused, never called international', () => {
  no('+1 107 555 1234', 'nanp-invalid');
  no('+1 207 555 12345', 'nanp-invalid');
});
t('the + bound is E.164: 8 to 15 digits', () => {
  no('+4412345', 'too-short');
  assert.strictEqual(ok('+44123456').e164, '+44123456');
  assert.strictEqual(ok('+441234567890123').e164, '+441234567890123');
  no('+4412345678901234', 'too-long');
});

// ── S5 extensions ────────────────────────────────────────────────────────────────────────────────────────────────
t('an extension in every spelling is carried and stored in RFC 3966 form', () => {
  for (const raw of ['(207) 555-1234 x12', '207-555-1234 ext 12', '207-555-1234 ext. 12', '2075551234 extension 12',
    '+12075551234;ext=12', '207 555 1234 #12']) {
    const a = ok(raw);
    assert.deepStrictEqual([a.e164, a.ext, a.canonical, a.display],
      ['+12075551234', '12', '+12075551234;ext=12', '(207) 555-1234 ext. 12'], raw);
  }
});
t('a number without an extension carries ext null and canonical equal to e164', () => {
  const a = ok('(207) 555-0134');
  assert.strictEqual(a.ext, null);
  assert.strictEqual(a.canonical, a.e164);
});

// ── S6 refuse, never guess ───────────────────────────────────────────────────────────────────────────────────────
t('every refusal names its reason', () => {
  no('', 'empty'); no('   ', 'empty');
  no('1-800-FLOWERS', 'letters');
  no('207+555-1234', 'plus-misplaced'); no('++12075551234', 'plus-misplaced');
  no('555-0134', 'too-short');
  no('(107) 555-1234', 'nanp-invalid'); no('(207) 155-1234', 'nanp-invalid'); no('1-055-555-1234', 'nanp-invalid');
  no('20755501341', 'ambiguous'); no('207555013411', 'ambiguous');
  no('2075550134123456', 'too-long');
  no('207*555*0134', 'bad-character');
});
t('a value that is not a string is refused by kind', () => {
  for (const v of [null, undefined, 2075550134, {}, [], true]) assert.deepStrictEqual(G.canon(v), { ok: false, reason: 'not-a-string' });
});
t('a refused number keys by its raw digits (the old rule), so nothing it cannot read is rewritten', () => {
  assert.strictEqual(G.key('555-0134'), '5550134');
  assert.strictEqual(G.key('1-800-FLOWERS'), '1800');
  assert.strictEqual(G.key(null), '');
});

// ── S7 idempotence ───────────────────────────────────────────────────────────────────────────────────────────────
t('the canonical form is a fixed point: canon(canonical) is the same answer', () => {
  for (const raw of ['(207) 555-0134', '+44 20 7946 0958', '207-555-1234 ext. 12', '1 (305) 555 0157']) {
    const a = ok(raw); assert.deepStrictEqual(G.canon(a.canonical), a, raw);
  }
});
t('display() is the answer\'s display for a readable number and the raw text, trimmed, otherwise', () => {
  assert.strictEqual(G.display('207 555 0172'), '(207) 555-0172');
  assert.strictEqual(G.display('  555-0134 '), '555-0134');
});

// ── the gift's surfaces ──────────────────────────────────────────────────────────────────────────────────────────
t('the exports are frozen and carry VERSION and EDGE', () => {
  assert.ok(Object.isFrozen(G));
  // C15: two parts at most, never a trailing .0 (v1, v1.2; never v1.0 or v1.2.0)
  assert.match(G.VERSION, /^v[1-9]\d*(\.[1-9]\d*)?$/);
  for (const bad of ['v1.0', 'v1.2.0', 'v0', '1.2']) assert.doesNotMatch(bad, /^v[1-9]\d*(\.[1-9]\d*)?$/);
  assert.match(G.EDGE, /does NOT/);
  assert.ok(Object.isFrozen(G.REASONS) && G.REASONS.includes('nanp-invalid'));
});
t('the gift is pure: no clock, no randomness, no network, no file write, no require', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  for (const bad of ['Date.now', 'new Date', 'Math.random', 'require(\'http', 'require(\'https', 'require(\'net',
    'writeFileSync', 'require(\'fs']) assert.ok(!src.includes(bad), bad);
});
t('CLI canon prints one canonical JSON line and exits 0, or 3 on a refusal', () => {
  assert.strictEqual(execFileSync('node', [FILE, 'canon', '(207) 555-0134'], { encoding: 'utf8' }),
    '{"canonical":"+12075550134","display":"(207) 555-0134","e164":"+12075550134","ext":null,"kind":"nanp","ok":true}\n');
  const r = spawnSync('node', [FILE, 'canon', '555-0134'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 3);
  assert.strictEqual(r.stdout, '{"ok":false,"reason":"too-short"}\n');
});
t('CLI stream reads JSON strings or {"phone": …} lines and answers each in order', () => {
  const input = '"(207) 555-0134"\n{"phone":"+44 20 7946 0958"}\n42\nnot json\n\n';
  const out = execFileSync('node', [FILE, 'stream'], { input, encoding: 'utf8' }).trim().split('\n').map(JSON.parse);
  assert.deepStrictEqual(out.map((a) => a.ok ? a.e164 : a.reason), ['+12075550134', '+442079460958', 'not-a-string', 'bad-line']);
});
t('CLI help names the verbs, the reasons and the edge; a wrong verb is usage, exit 2', () => {
  const h = execFileSync('node', [FILE, '--help'], { encoding: 'utf8' });
  for (const w of ['canon', 'stream', 'nanp-invalid', 'does NOT']) assert.ok(h.includes(w), w);
  assert.strictEqual(spawnSync('node', [FILE, 'nope'], { encoding: 'utf8' }).status, 2);
});
t('in a browser the gift attaches as window.ForestGifts[\'phone-canon\']', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  const win = {};
  new Function('window', 'module', src.replace(/^#!.*\n/, ''))(win, undefined);
  assert.strictEqual(win.ForestGifts['phone-canon'].canon('2075550186').e164, '+12075550186');
});

console.log('phone-canon battery: ' + n + '/' + n + ' passed');
