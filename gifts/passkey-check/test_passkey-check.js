#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* The corpus is the test: made once with real signatures, two of them a real Chromium's (plumb/bless_passkey-check.cjs). Run from anywhere: node test_passkey-check.js */
'use strict';
const cp = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const G = require('./passkey-check.js'); const FILE = path.join(__dirname, 'passkey-check.js');
const CASES = JSON.parse(fs.readFileSync([path.join(__dirname, 'cases.json'), path.join(__dirname, 'plumb/corpus/cases.json')].find(fs.existsSync), 'utf8'));      // beside it where it's served, in the Plumb where it's made
let ran = 0; let bad = 0; const ok = (name, good, more) => { ran++; if (!good) { bad++; console.error(`FAIL: ${name}  ${more === undefined ? '' : JSON.stringify(more)}`); } };
for (const x of CASES) { const g = G.check(x.case); ok(x.name, JSON.stringify(g) === JSON.stringify(x.want), g); }
ok('every word it can say has a case, and it says no word that is not listed', Object.keys(G.WHY).every((w) => CASES.some((x) => x.want.why === w)) && CASES.every((x) => x.want.ok || G.WHY[x.want.why]));
/* A bent answer whose signature is good over its bent bytes is only refused by the rule it breaks. */
ok('most of the refusals here carry a good signature', CASES.filter((x) => !x.want.ok && x.signed).length > 25);
const good = CASES.find((x) => x.want.ok && x.case.key.count > 0).case; const again = JSON.parse(JSON.stringify(good)); again.key.count = G.check(good).count;
ok('count written down, the same yes is refused the next time', G.check(again).why === 'count-went-back');
const was = JSON.stringify(good); G.check(good); ok('it changes nothing it was handed', JSON.stringify(good) === was);
for (const odd of [undefined, null, 1, 'x', [], {}, { asked: null, key: null, answer: null }, { asked: { challenge: {}, origin: [], site: 1 }, key: { id: {}, spki: 1, count: NaN }, answer: { id: [], client: {}, auth: 1, sig: null } }]) ok(`handed ${JSON.stringify(odd)}, it says so and never throws`, (() => { try { return G.check(odd).why === 'not-a-case'; } catch (e) { return false; } })());
for (const part of ['client', 'auth', 'sig']) { const big = JSON.parse(was); big.answer[part] = 'A'.repeat(65540); ok(`a ${part} far past what a browser sends isn't read`, G.check(big).why === 'not-a-case'); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pk-')); const f = path.join(tmp, 'c.json'); const run = (...a) => cp.spawnSync(process.execPath, [FILE, ...a], { encoding: 'utf8' });
fs.writeFileSync(f, was); let r = run('check', f); ok('from the command line a yes is exit 0 and one line', r.status === 0 && JSON.parse(r.stdout).ok === true && r.stdout.endsWith('}\n'), r.stdout);
fs.writeFileSync(f, JSON.stringify(again)); r = run('check', f); ok('a no is exit 1 and says why', r.status === 1 && JSON.parse(r.stdout).why === 'count-went-back', r.stdout);
fs.writeFileSync(f, '{'); r = run('check', f); ok('a file that is no JSON is exit 2, in plain words', r.status === 2 && !r.stdout && !/at .*js:/.test(r.stderr), r.stderr); r = run('check', path.join(tmp, 'none')); ok('and so is no file', r.status === 2 && !/at .*js:/.test(r.stderr));
for (const a of [[], ['check'], ['sign', f], ['check', f, f]]) { r = run(...a); ok(`"${a.length ? a[0] : ''}" with ${a.length} word(s) shows how it's used`, r.status === 2 && /passkey-check\.js check CASE/.test(r.stderr)); }
r = run('--help'); ok('--help says what it does not do', r.status === 0 && r.stdout.includes(G.EDGE)); ok('the README prints the same edge', fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8').includes(G.EDGE));
fs.rmSync(tmp, { recursive: true, force: true }); console.log(`${bad ? 'RED' : 'GREEN'}: ${ran - bad} of ${ran}`); process.exitCode = bad || ran < CASES.length ? 1 : 0;
