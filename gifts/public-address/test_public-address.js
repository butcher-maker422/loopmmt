#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// The battery for public-address. node test_public-address.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const FILE = path.join(__dirname, 'public-address.js');
const { isPublic, judge, KINDS, LIMITS, EDGE, VERSION } = require(FILE);
let n = 0;
const test = (name, f) => { f(); n++; console.log('ok ' + n + ' - ' + name); };
const kind = (t) => { const r = judge(t); return r.ok ? r.kind : r.law; };
const cli = (...a) => { const r = spawnSync(process.execPath, [FILE, ...a], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };

test('IPv4: every range, at its first and last address and one past each end', () => {
  const ranges = { 'this-network': [['0.0.0.0', '0.255.255.255']], private: [['10.0.0.0', '10.255.255.255'], ['172.16.0.0', '172.31.255.255'], ['192.168.0.0', '192.168.255.255']],
    shared: [['100.64.0.0', '100.127.255.255']], loopback: [['127.0.0.0', '127.255.255.255']], 'link-local': [['169.254.0.0', '169.254.255.255']], protocol: [['192.0.0.0', '192.0.0.255']],
    documentation: [['192.0.2.0', '192.0.2.255'], ['198.51.100.0', '198.51.100.255'], ['203.0.113.0', '203.0.113.255']], relay: [['192.88.99.0', '192.88.99.255']], testing: [['198.18.0.0', '198.19.255.255']],
    multicast: [['224.0.0.0', '239.255.255.255']], reserved: [['240.0.0.0', '255.255.255.255']] };
  const num = (t) => t.split('.').reduce((a, b) => a * 256 + Number(b), 0), dot = (v) => [16777216, 65536, 256, 1].map((d) => Math.floor(v / d) % 256).join('.');
  const taken = Object.values(ranges).flat();
  for (const [k, list] of Object.entries(ranges)) for (const [a, b] of list) {
    assert.strictEqual(kind(a), k, a); assert.strictEqual(kind(b), k, b); assert.strictEqual(isPublic(a), false); assert.strictEqual(isPublic(b), false);
    for (const v of [num(a) - 1, num(b) + 1]) if (v >= 0 && v < 4294967296 && !taken.some(([x, y]) => v >= num(x) && v <= num(y))) assert.strictEqual(kind(dot(v)), 'public', dot(v));
  }
});
test('IPv6: the same', () => {
  for (const [t, k] of Object.entries({ '::': 'unspecified', '::1': 'loopback', '::2': 'reserved', 'fc00::': 'private', 'fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff': 'private', 'fbff::': 'reserved', 'fe00::': 'reserved',
    'fe80::': 'link-local', 'febf:ffff::': 'link-local', 'fec0::': 'site-local', 'feff:ffff::': 'site-local', 'fe7f::': 'reserved', 'ff00::': 'multicast', 'ff02::1': 'multicast',
    '64:ff9b:1::': 'translator', '64:ff9b:1:ffff::': 'translator', '64:ff9b:2::': 'reserved', '2001::': 'protocol', '2001:1ff:ffff::': 'protocol', '2001:200::': 'public',
    '2001:db8::': 'documentation', '2001:db8:ffff::': 'documentation', '2001:db7:ffff::': 'public', '2001:db9::': 'public', '3fff::': 'documentation', '3fff:fff:ffff::': 'documentation', '3fff:1000::': 'public',
    '2002::': 'relay', '2002:7f00:1::': 'relay', '2002:808:808::': 'relay', '2003::': 'public', '2000::': 'public', '3ffe::': 'public', '1fff:ffff::': 'reserved', '4000::': 'reserved', '2606:4700::1111': 'public' }))
    { assert.strictEqual(kind(t), k, t); assert.strictEqual(isPublic(t), k === 'public', t); }
});
test('an IPv4 address in an IPv6 coat is judged by the IPv4, and handed back', () => {
  for (const [t, c, k] of [['::ffff:127.0.0.1', '127.0.0.1', 'loopback'], ['::ffff:7f00:1', '127.0.0.1', 'loopback'], ['::FFFF:169.254.169.254', '169.254.169.254', 'link-local'], ['64:ff9b::10.0.0.1', '10.0.0.1', 'private'],
    ['64:ff9b::808:808', '8.8.8.8', 'public'], ['::ffff:8.8.8.8', '8.8.8.8', 'public'], ['0:0:0:0:0:ffff:192.168.1.1', '192.168.1.1', 'private']])
    { const r = judge(t); assert.deepStrictEqual([r.carries, r.kind, r.family, r.public], [c, k, 6, k === 'public'], t); }
  assert.strictEqual(judge('8.8.8.8').carries, null); assert.strictEqual(judge('2606:4700::1').carries, null);
  assert.strictEqual(kind('::127.0.0.1'), 'reserved', 'the old coat with no ffff is not public either');
  assert.strictEqual(kind('::fffe:8.8.8.8'), 'reserved');
});
test('text that isn\'t an address, in every way there is to miswrite one', () => {
  for (const t of ['', ' ', '8.8.8.8 ', ' 8.8.8.8', '8.8.8', '8.8.8.8.8', '8.8.8.256', '8.8.8.-1', '8.8.8.1e1', '0x7f.0.0.1', '2130706433', '012.0.0.1', '8.8.8.08', '00.0.0.0', '8.8.8.8/8', '８.8.8.8', '8,8,8,8', 'localhost',
    '[::1]', '::1%eth0', ':', ':::', '1::2::3', '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7:8::', '::1:2:3:4:5:6:7:8', '1:2:3:4:5:6:7:8::9', '12345::', 'g::', ':1:2:3:4:5:6:7', '1:2:3:4:5:6:7:', '::ffff:127.0.0.01', '::127.0.0.1:1',
    '1.2.3.4::', '::1.2.3', '1:2:3:4:5:6:7:1.2.3.4', '::ffff:1.2.3.4\n', '8.8.8.8\n', '8.8.8.8\0'])
    { assert.deepStrictEqual(judge(t), { ok: false, law: 'address', at: null }, JSON.stringify(t)); assert.strictEqual(isPublic(t), false); }
});
test('and in every way there is to write one right', () => {
  const full = '2606:4700:0000:0000:0000:0000:0000:0001';
  for (const t of ['2606:4700::1', '2606:4700::0001', '2606:4700:0:0:0:0:0:1', '2606:4700:0::0:1', '2606:4700::0.0.0.1', '2606:4700:0:0:0:0:0.0.0.1', full]) assert.strictEqual(judge(t).address, full, t);
  assert.strictEqual(judge('2A00:ABCD::').address, '2a00:abcd:0000:0000:0000:0000:0000:0000');
  assert.strictEqual(judge('1:2:3:4:5:6:7::').address, '0001:0002:0003:0004:0005:0006:0007:0000'); assert.strictEqual(judge('::2:3:4:5:6:7:8').ok, true);
  assert.strictEqual(judge('8.8.8.8').address, '8.8.8.8');
});
test('only a string is read, and nothing of anybody\'s runs', () => {
  let ran = 0; const sly = { toString() { ran++; return '8.8.8.8'; }, length: 7, split() { ran++; return ['8', '8', '8', '8']; } };
  for (const v of [undefined, null, 8, 2130706433n, true, [], ['8.8.8.8'], {}, sly, new String('8.8.8.8'), '8'.repeat(101)]) { assert.deepStrictEqual(judge(v), { ok: false, law: 'text', at: null }); assert.strictEqual(isPublic(v), false); }
  assert.strictEqual(ran, 0); assert.strictEqual(judge('8'.repeat(LIMITS.text)).law, 'address');
});
test('the same text gives the same answer, and an answer can be changed without changing the next', () => {
  const a = judge('::ffff:10.0.0.1'), b = JSON.stringify(a); a.public = true; assert.strictEqual(JSON.stringify(judge('::ffff:10.0.0.1')), b);
  assert.ok(Object.isFrozen(KINDS) && Object.isFrozen(LIMITS) && Object.isFrozen(require(FILE)));
});
test('the command line: a line for each, and an exit you can build on', () => {
  let r = cli('8.8.8.8', '2606:4700::1111'); assert.strictEqual(r.code, 0); assert.deepStrictEqual(r.out.trim().split('\n').map((l) => JSON.parse(l).public), [true, true]);
  r = cli('8.8.8.8', '127.0.0.1', 'no'); assert.strictEqual(r.code, 3); assert.deepStrictEqual(r.out.trim().split('\n').map((l) => JSON.parse(l).kind || JSON.parse(l).law), ['public', 'loopback', 'address']);
  r = cli(); assert.strictEqual(r.code, 2); assert.strictEqual(r.out, ''); assert.ok(r.err.includes(EDGE)); assert.strictEqual(cli('--what').code, 2); assert.strictEqual(cli('8.8.8.8', '--x').code, 2);
  r = cli('--help'); assert.strictEqual(r.code, 0); assert.ok(r.out.includes(EDGE) && r.out.includes(VERSION));
});
test('in a browser it is window.ForestGifts', () => {
  const window = {}; new Function('window', 'module', 'require', fs.readFileSync(FILE, 'utf8').replace(/^#!.*/, ''))(window, undefined, undefined);
  assert.strictEqual(window.ForestGifts['public-address'].isPublic('192.168.0.1'), false); assert.strictEqual(window.ForestGifts['public-address'].isPublic('9.9.9.9'), true);
});
test('the README prints the edge, and its example does what it says', () => {
  const readme = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8'); assert.ok(readme.includes(EDGE));
  const src = fs.readFileSync(FILE, 'utf8'); assert.ok(src.includes('// ' + EDGE));
  for (const m of readme.matchAll(/^isPublic\('([^']+)'\);?\s+\/\/ (true|false)/gm)) assert.strictEqual(String(isPublic(m[1])), m[2], m[1]);
});
console.log(n + '/' + n + ' passed');
