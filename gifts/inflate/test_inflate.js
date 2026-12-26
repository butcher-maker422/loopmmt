#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_inflate.js — inflate's battery: node test_inflate.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), zlib = require('zlib');
const FILE = path.join(__dirname, 'inflate.js'), I = require(FILE), B = (x, k) => Buffer.from(x, k);
let n = 0, seed = 5; const t = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.message.slice(0, 400)); process.exitCode = 1; } };
const rnd = (k) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % k; };
const some = () => { const kinds = 1 + rnd(50), b = B(Array.from({ length: rnd(3000) }, () => 50 + rnd(kinds))); return rnd(3) ? b : Buffer.concat([b, b]); };
const page = B('the same few words, and the same few words, and then some others\n'.repeat(9)), same = (a, b) => assert(B(b).equals(B(a)), 'the bytes differ');
const how = (b, o) => I.open(b, o).how, eq = assert.deepStrictEqual, pack = { gzip: zlib.gzipSync, zlib: zlib.deflateSync, raw: zlib.deflateRawSync };
const bent = (b, at) => { const c = B(b); c[at < 0 ? c.length + at : at] ^= 1; return c; };

t('a gzip, a zlib stream and a bare one come out as they went in, over every strategy, level and window', () => {
  for (let k = 0; k < 600; k++) { const as = ['gzip', 'zlib', 'raw'][k % 3], b = some(), z = pack[as](b, { level: rnd(10), strategy: rnd(5), windowBits: 9 + rnd(7) }), r = I.open(z, { as }); eq([r.how, r.as, r.end], [null, as, z.length]); same(r.out, b); }
});
t('zlib and gzip are told apart by their first bytes, and anything else is taken for a bare stream', () => { eq(['gzip', 'zlib', 'raw'].map((as) => I.open(pack[as](page)).as), ['gzip', 'zlib', 'raw']); same(I.inflate(zlib.gzipSync(page)), page); same(I.inflate(zlib.deflateSync(page)), page); same(I.inflate(zlib.deflateRawSync(page)), page); });
t('it says where the packed bytes ended, so what stands behind them can be read', () => { for (const as of ['gzip', 'zlib', 'raw']) { const z = pack[as](page), r = I.open(Buffer.concat([z, B('and more')]), { as }); eq([r.how, r.end], [null, z.length]); } const two = Buffer.concat([zlib.gzipSync(page), zlib.gzipSync(B('the second'))]); same(I.open(two.subarray(I.open(two).end)).out, B('the second')); });
t('a gzip\'s head: a name, a note, extra parts and its own sum', () => {
  const g = zlib.gzipSync(page), head = (flags, rest) => Buffer.concat([g.subarray(0, 3), B([flags]), g.subarray(4, 10), rest, g.subarray(10)]);
  for (const h of [head(8, B('a.txt\0')), head(16, B('said\0')), head(4, B('\x03\0abc')), head(28, B('\x01\0an\0c\0'))]) same(I.inflate(h), page);
  const s = head(2, B('')).subarray(0, 10), sum = I.crc32(s) & 0xffff; same(I.inflate(head(2, B([sum & 255, sum >> 8]))), page); eq(how(head(2, B('no'))), 'bad'); eq(how(head(32, B(''))), 'bad'); eq(how(bent(g, 2), { as: 'gzip' }), 'bad');
  for (const cut of [1, 5, 9]) eq(how(g.subarray(0, cut), { as: 'gzip' }), 'short'); eq(how(head(8, B('no end')).subarray(0, 14)), 'short'); eq(how(head(4, B([255, 255]))), 'short'); eq(how(B([31, 139, 8, 2, 0, 0, 0, 0, 0, 0, 1])), 'short');
});
t('the sums are held: a gzip\'s and its length, and a zlib stream\'s', () => { const g = zlib.gzipSync(page), z = zlib.deflateSync(page); eq([how(bent(g, -8)), how(bent(g, -1)), how(bent(z, -1)), how(bent(z, -4))], ['bad', 'bad', 'bad', 'bad']); eq(I.open(bent(g, -8)).out.length, 0); });
t('one cut short gives what came before the cut, and says short', () => { for (const as of ['gzip', 'zlib', 'raw']) { const z = pack[as](page, { level: 0 }), r = I.open(z.subarray(0, 60), { as }); eq(r.how, 'short'); assert(r.out.length > 20); same(r.out, page.subarray(0, r.out.length)); eq(r.end, 0); } eq(how(zlib.gzipSync(page).subarray(0, -1)), 'short'); eq(how(zlib.deflateSync(page).subarray(0, -1)), 'short'); eq(how(new Uint8Array(0)), 'short'); eq(how(B([120]), { as: 'zlib' }), 'short'); });
t('a damaged one never throws from open, and ends as zlib ends', () => {
  let bad = 0; for (let k = 0; k < 2000; k++) { const z = B(zlib.deflateRawSync(some())); for (let j = 0; j <= rnd(3); j++) z[rnd(Math.min(z.length, 40))] ^= 1 << rnd(8); const r = I.open(z, { as: 'raw' }); let want = null; try { want = zlib.inflateRawSync(z); } catch (e) { want = e.code; }
    if (r.how === null) same(r.out, want); else { eq(want, { bad: 'Z_DATA_ERROR', short: 'Z_BUF_ERROR' }[r.how]); bad++; } } assert(bad > 700);
});
t('it stops at the room it was given, and never makes more', () => { const bomb = zlib.gzipSync(Buffer.alloc(5e6)); eq([how(bomb, { most: 5e6 }), how(bomb, { most: 5e6 - 1 }), how(bomb, { most: 0 })], [null, 'big', 'big']); assert(I.open(bomb, { most: 1000 }).out.length <= 1000); assert.throws(() => I.inflate(bomb, 1000), /more in it than you allowed/); });
t('inflate is whole or it throws, in words', () => { assert.throws(() => I.inflate(zlib.gzipSync(page).subarray(0, 30)), /cut short/); assert.throws(() => I.inflate(bent(zlib.gzipSync(page), -8)), /damaged/); assert.throws(() => I.inflate('text'), TypeError); assert.throws(() => I.inflate(page, -1), /most/); });
t('inflateRaw takes the whole of what it was handed, as a zip\'s reader needs', () => { const z = zlib.deflateRawSync(page); same(I.inflateRaw(z), page); same(I.inflateRaw(z, page.length), page); assert.throws(() => I.inflateRaw(z, page.length - 1), /allowed/); assert.throws(() => I.inflateRaw(Buffer.concat([z, B('xy')])), /2 bytes were left over/); assert.throws(() => I.inflateRaw(null), TypeError); });
t('the sums by themselves', () => { eq([I.crc32(B('123456789')), I.adler32(B('Wikipedia')), I.adler32(new Uint8Array(0))], [0xcbf43926, 0x11e60398, 1]); const b = Buffer.alloc(12e6, 255), z = zlib.deflateSync(b, { level: 1 }); eq(I.adler32(b), z.readUInt32BE(z.length - 4)); /* long enough that a sum nobody trims runs past the whole numbers */ });
t('a head that asks for a dictionary, or says another packing, is bad and not guessed at', () => { eq(how(zlib.deflateSync(page, { dictionary: B('the same few words') }), { as: 'zlib' }), 'bad'); eq(how(Buffer.concat([B([0x78, 0xbb]), zlib.deflateSync(page).subarray(2)]), { as: 'zlib' }), 'bad'); eq(how(B([0x79, 0x9c, 3, 0]), { as: 'zlib' }), 'bad'); eq(how(B([0x88, 0x1c, 3, 0]), { as: 'zlib' }), 'bad'); });
t('each broken law by its name, and the caller\'s code never runs', () => { for (const b of [null, 'x', [1], new Uint16Array(1)]) eq(I.open(b).law, 'bytes'); for (const o of [null, 1, { a: 1 }]) eq(I.open(page, o).law, 'options'); for (const as of ['zip', 5]) eq(I.open(page, { as }).law, 'as'); for (const most of [-1, 1.5, 1073741825]) eq(I.open(page, { most }).law, 'most'); let ran = 0; eq(I.open(page, Object.defineProperty({}, 'as', { get() { ran++; }, enumerable: true })).law, 'as'); eq(ran, 0); });
t('the same bytes give the same answer, the bytes handed in are left alone, and the exports are frozen', () => { const z = zlib.gzipSync(page), was = B(z); same(I.inflate(z), I.inflate(z)); same(z, was); assert(Object.isFrozen(I) && Object.isFrozen(I.LIMITS) && Object.isFrozen(I.WORDS)); });
t('the command line: bytes out, a refusal in words with nothing on stdout, usage', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'inflate-')), f = path.join(d, 'f'), run = (...a) => cp.spawnSync('node', [FILE, ...a]); const all = B(Array.from({ length: 70000 }, (_, i) => i * 7 & 255));
  fs.writeFileSync(f, zlib.gzipSync(all)); let r = run(f); eq(r.status, 0); same(r.stdout, all); r = run(f, '--most', '10'); eq([r.status, r.stdout.length, JSON.parse(r.stderr).law], [3, 0, 'big']); fs.writeFileSync(f, zlib.deflateRawSync(page)); same(run('--raw', f).stdout, page); fs.writeFileSync(f, zlib.gzipSync(page).subarray(0, 40)); r = run(f); eq([r.status, r.stdout.length, JSON.parse(r.stderr).law], [3, 0, 'short']);
  same(cp.spawnSync('node', [FILE, '-'], { input: zlib.deflateSync(page) }).stdout, page); eq([run().status, run(f, '--most').status, run(f, '--most', 'x').status, run(f, f).status, run('--what', f).status, run(path.join(d, 'none')).status], [2, 2, 2, 2, 2, 3]); r = run('--help'); assert(r.status === 0 && r.stdout.toString().includes(I.EDGE)); fs.rmSync(d, { recursive: true });
});
t('in a browser it joins window.ForestGifts', () => { const w = {}; new Function('window', 'module', 'require', fs.readFileSync(FILE, 'utf8').replace(/^#!.*/, ''))(w, undefined, undefined); same(w.ForestGifts.inflate.inflate(zlib.gzipSync(page)), page); });
t('the edge is the one the README prints', () => assert(fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8').replace(/\s+/g, ' ').includes(I.EDGE)));
console.log(n + '/17' + (process.exitCode ? '' : ' ok'));
if (n !== 17) process.exitCode = 1;
