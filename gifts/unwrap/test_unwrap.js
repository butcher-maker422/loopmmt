#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_unwrap.js — unwrap's battery: node test_unwrap.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), zlib = require('zlib');
const FILE = path.join(__dirname, 'unwrap.js'), U = require(FILE), B = (x, k) => Buffer.from(x, k);
let n = 0; const t = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.message.slice(0, 500)); process.exitCode = 1; } };
const KEY = 'word_Zq81-this-is-the-one', find = (s) => (s.includes(KEY) ? [KEY] : []);
const at = (b, o) => { const r = U.look(b, find, o); return r.found.length ? r.found[0].by.join('>') || 'plain' : r.answer; }, shut = (b, o) => U.read(b, o).shut.map((s) => s.by.concat(s.why).join('>'));
// an archive that packs nothing shows its words as they stand too, so this one answers with the reading furthest in
const inn = (b, o) => { const r = U.read(b, o).readings.filter((x) => x.text.includes(KEY)).map((x) => x.by); return r.length ? r.reduce((a, c) => (c.length > a.length && !c.includes('lines') ? c : a)).join('>') : 'none'; };
const crc = (b) => zlib.crc32 ? zlib.crc32(b) : U_crc(b), U_crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
const le = (n, v) => { const b = Buffer.alloc(n); b.writeUIntLE(v, 0, n); return b; };
// a zip made by hand: [name, bytes, { flags, how, sum, full }]
function zip(files, o = {}) {
  const front = B(o.front || ''), rows = [], parts = [front];
  let at0 = front.length;
  for (const [name, body, x = {}] of files) {
    const how = x.how === undefined ? 8 : x.how, packed = how === 8 ? zlib.deflateRawSync(body) : body, nm = B(name);
    const mid = Buffer.concat([le(2, x.flags || 0), le(2, how), le(4, 0), le(4, x.sum === undefined ? crc(body) : x.sum), le(4, packed.length), le(4, x.full === undefined ? body.length : x.full), le(2, nm.length)]);
    parts.push(B('PK\x03\x04'), le(2, 20), mid, le(2, 0), nm, packed);
    rows.push(Buffer.concat([B('PK\x01\x02'), le(2, 20), le(2, 20), mid, le(2, 0), le(2, 0), le(2, 0), le(2, 0), le(4, 0), le(4, at0 - front.length), nm]));
    at0 += 30 + nm.length + packed.length;
  }
  const dir = Buffer.concat(rows), said = B(o.comment || '');
  return Buffer.concat(parts.concat(dir, B('PK\x05\x06'), le(4, 0), le(2, files.length), le(2, o.count === undefined ? files.length : o.count), le(4, dir.length), le(4, at0 - front.length), le(2, said.length), said));
}
function tar(files) {
  const out = [];
  for (const [name, body, kind = '0', prefix = ''] of files) {
    const h = Buffer.alloc(512); h.write(name, 0, 100); h.write(body.length.toString(8).padStart(11, '0'), 124); h.write('        ', 148); h.write(kind, 156); h.write('ustar', 257); h.write('00', 263); h.write(prefix, 345);
    h.write(h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ', 148);
    out.push(h, body, Buffer.alloc((512 - body.length % 512) % 512));
  }
  return Buffer.concat(out.concat(Buffer.alloc(1024)));
}
const page = B('first line\nthe word is ' + KEY + ' and that is all\n');

t('a file as it stands is the first reading, letter for letter', () => { const r = U.read(page); assert(r.ok && r.readings[0].by.length === 0 && r.readings[0].text === page.toString()); assert.deepStrictEqual(r.shut, []); assert.strictEqual(at(page), 'plain'); });
t('three answers, and the last two are never mixed up', () => {
  assert.strictEqual(U.look(page, find).answer, 'found'); assert.strictEqual(U.look(B('nothing to see here at all'), find).answer, 'nothing found');
  assert.strictEqual(U.look(Buffer.concat([B('Rar!\x1a\x07'), Buffer.alloc(40)]), find).answer, 'not all read'); assert.strictEqual(U.look(Buffer.concat([B('Rar!\x1a\x07'), page]), find).answer, 'found');
});
t('base64: a run in a line, one glued to the word before it, the web\'s letters, and lines wrapped, quoted or joined by marks', () => {
  const s = page.toString('base64');
  for (const k of [0, 1, 2, 3]) assert.strictEqual(at(B('k' + 'x'.repeat(k) + s + ' after')), 'base64', 'glued by ' + (k + 1));
  assert.strictEqual(at(B('t=' + B('\u00ff\u00fe\u00fb~~ ' + KEY + ' ~~??>>').toString('base64url'))), 'base64');
  const rows = s.match(/.{1,20}/g); for (const by of ['\n', '\r\n', '",\n  "', '" +\n"', '\\\n', '\n> ']) assert.strictEqual(at(B('"' + rows.join(by) + '"')), 'base64', JSON.stringify(by));
  for (const by of ['\n--\n', '" and so on\n"']) assert.strictEqual(at(B('"' + rows.join(by) + '"')), 'nothing found');      // cut by something else, it is not one run
  assert.strictEqual(at(B(s.match(/.{1,12}/g).join('\n'))), 'nothing found');                       // rows as short as words are words
  const exact = (b, k) => U.read(B(b.toString(k))).readings.find((r) => r.by.join() === 'base64').text;
  for (const more of ['', 'x', 'xy']) for (const k of ['base64', 'base64url']) { const w = '~~~???>>>~~~ and words \u00ff\u00fe\u00fb ' + more; assert.strictEqual(exact(B(w), k), w); }
  const wrapped = (x) => B(x).toString('base64').match(/.{1,20}/g).join('\n'); assert.strictEqual(at(B(wrapped('one that ends in a mark..') + '\n' + wrapped('and then ' + KEY + ' in the next'))), 'base64');   // the first ends, the second begins
  const all = U.read(B(wrapped('one that ends in a mark..') + '\n' + wrapped('and this is the next of them'))).readings.map((r) => r.text); for (const w of ['one that ends in a mark..', 'and this is the next of them']) assert(all.includes(w), w);
  const full = 'one that ends in a mark, so it does'.slice(0, 28), both = U.read(B(wrapped(full) + '\n' + wrapped('and this is the next of them'))).readings.map((r) => r.text); assert(both.includes(full) && both.includes('and this is the next of them'));
  const odd = wrapped('this one comes out even, no mark'.slice(0, 30)); assert.strictEqual(odd.length % 21 % 4, 0); assert(U.read(B(odd + '\nhello')).readings.some((r) => r.text === 'this one comes out even, no ma'));      // the word after a run is not the end of it
});
t('hex, in either case, and percent runs', () => { assert.strictEqual(at(B('0x' + page.toString('hex'))), 'hex'); assert.strictEqual(at(B(page.toString('hex').toUpperCase() + '7')), 'hex'); assert.strictEqual(at(B('q=' + Array.from(page, (c) => '%' + c.toString(16).padStart(2, '0')).join(''))), 'percent'); assert.strictEqual(U.read(B('100%-off-everything-today-only')).readings.length, 1); });
t('wide letters, with a mark in front or none, wherever they start', () => {
  const w32 = (big) => Buffer.concat(Array.from(page, (c) => (big ? B([0, 0, 0, c]) : B([c, 0, 0, 0])))), be = B(page.toString(), 'utf16le').swap16();
  assert.strictEqual(at(B(page.toString(), 'utf16le')), 'utf-16le'); assert.strictEqual(at(Buffer.concat([B([255, 254]), B(page.toString(), 'utf16le')])), 'utf-16le'); assert.strictEqual(at(be), 'utf-16be'); assert.strictEqual(at(Buffer.concat([B([1]), be])), 'utf-16be');
  assert.strictEqual(at(w32(false)), 'utf-32le'); assert.strictEqual(at(w32(true)), 'utf-32be'); assert.strictEqual(at(B(page.toString('base64'), 'utf16le')), 'utf-16le>base64');
});
t('tags out, and one that ends a line leaves a line\'s end', () => {
  assert.strictEqual(at(B('<p>' + KEY.slice(0, 9) + '<b class="x">' + KEY.slice(9) + '</b></p>')), 'tags');
  assert.strictEqual(U.read(B('<td>one</td><td>two</td>')).readings[1].text, '\none\n\ntwo\n'); assert.strictEqual(U.read(B('<w:r>o</w:r><w:p/>n<trim>e</trim>')).readings[1].text, 'o\nne'); assert.strictEqual(U.read(B('a < b and c > d')).readings.length, 2);
});
t('codes: names for a mark, numbers, and \\u; what is no letter is left as it was', () => {
  const second = (s) => U.read(B(s)).readings[1];
  assert.strictEqual(second('a&lowbar;b&#95;c&#x5F;d&#95e&commat;\\u005f').text, 'a_b_c_d_e@_'); assert.strictEqual(second('\\ud83d\\ude00 \\ud83d!').text, '\u{1f600} \ufffd!');
  for (const s of ['&copy; &nosuch; &constructor;', '&#0; &#xD800; &#1114112;', '&amp']) assert.strictEqual(U.read(B(s)).readings.length, 1, s); assert.strictEqual(second('&amp;lt;').text, '&lt;');
});
t('soft breaks in mail are taken out, and = is left alone in a text that has none', () => { assert.strictEqual(at(B('the word is ' + KEY.slice(0, 7) + '=\r\n' + KEY.slice(7))), 'soft breaks'); assert.strictEqual(U.read(B('a=\nb=5Fc=E9=07')).readings[1].text, 'ab_c=E9=07'); assert.strictEqual(U.read(B('a=5Fb')).readings.length, 1); });
t('letters that draw nothing are taken out', () => { for (const c of ['\u200b', '\u00ad', '\u2060', '\ufeff', '\ufe0f', '\u202e', '\u{e0041}', '\u{e0100}', '\u0085']) assert.strictEqual(at(B('x ' + KEY.slice(0, 5) + c + KEY.slice(5))), 'unseen letters', c.codePointAt(0).toString(16)); assert.strictEqual(U.read(B('na\u00efve \u4e2d\u6587 \u05d0')).readings.length, 1); });
t('a word broken over two lines is whole in the last reading, and the word after it stays apart', () => { const r = U.read(B(KEY.slice(0, 9) + '  \n\n\t' + KEY.slice(9) + '\nnext')); assert.strictEqual(r.readings[1].text, KEY + '\n' + KEY.slice(9) + 'next'); assert.deepStrictEqual(r.readings[1].by, ['lines']); });
t('several at once are said in order', () => assert.strictEqual(at(B('<i>' + KEY.slice(0, 4) + '</i>&lowbar;' + KEY.slice(5, 9) + '\u200b\n' + KEY.slice(9))), 'tags>codes>unseen letters>lines'));
t('a gzip: its name, its extra parts, a second one behind it, and what is left over', () => {
  const g = zlib.gzipSync(page), head = (flags, rest) => Buffer.concat([g.subarray(0, 3), B([flags]), g.subarray(4, 10), rest, g.subarray(10)]);
  assert.strictEqual(at(g), 'gzip'); assert.strictEqual(at(head(8, B('a.txt\0'))), 'gzip'); assert.strictEqual(at(head(4, B('\x03\x00abc'))), 'gzip'); assert.strictEqual(at(head(28, B('\x01\x00an\0c\0'))), 'gzip');
  const h = head(2, B('')).subarray(0, 10); assert.strictEqual(at(head(2, le(2, crc(h) & 0xffff))), 'gzip'); assert.deepStrictEqual(shut(head(2, B('no'))), ["gzip>wouldn't open"]); assert.deepStrictEqual(shut(head(32, B(''))), ["gzip>wouldn't open"]);
  assert.strictEqual(at(Buffer.concat([zlib.gzipSync(B('nothing')), g])), 'after the gzip>gzip'); assert.deepStrictEqual(shut(Buffer.concat([g, Buffer.alloc(9)])), []); assert.strictEqual(U.read(Buffer.concat([g, Buffer.alloc(9)])).readings.length, U.read(g).readings.length);
});
t('a gzip cut short gives what came out of it and says so; a damaged one gives nothing', () => {
  const g = zlib.gzipSync(page, { level: 0 }), r = U.read(g.subarray(0, g.length - 3)); assert.strictEqual(r.readings.some((x) => x.text === page.toString()), true); assert.deepStrictEqual(r.shut, [{ by: ['gzip'], why: 'cut short' }]);
  const bad = B(g); bad[bad.length - 6] ^= 1; assert.deepStrictEqual(shut(bad), ["gzip>wouldn't open"]); assert.strictEqual(U.look(bad, () => []).answer, 'not all read'); const bent = B(g); bent[bent.length - 1] ^= 1; assert.deepStrictEqual(shut(bent), ["gzip>wouldn't open"]);
  assert.deepStrictEqual(shut(B('\x1f\x8b\x08', 'latin1')), ['gzip>cut short']); assert.deepStrictEqual(shut(B('\x1f\x8b\x08\0\0\0\0\0\0\0\x03\x02', 'latin1')), ["gzip>wouldn't open"]);   // a copy of three letters from before the first
  assert.deepStrictEqual(shut(B('\x1f\x8b\x07\0\0\0\0\0\0\0', 'latin1')), ["gzip>wouldn't open"]);
});
t('inflate agrees with zlib over its strategies and sizes', () => {
  let seed = 7; const rnd = (k) => { seed = (seed * 1103515245 + 12345) >>> 0; return (seed >>> 8) % k; };
  for (let k = 0; k < 160; k++) { const b = Buffer.from(Array.from({ length: rnd(3000) }, () => 97 + rnd(1 + rnd(26)))), g = zlib.gzipSync(b, { level: 1 + rnd(9), strategy: rnd(5) }), r = U.read(g); assert.deepStrictEqual(r.shut, []); if (b.length) assert(r.readings.some((x) => x.by.join() === 'gzip' && x.text === b.toString()), 'case ' + k); }
  const far = Buffer.concat([page, Buffer.alloc(32700 - page.length, 46), page]); assert(U.read(zlib.gzipSync(far)).readings.some((x) => x.text === far.toString()));
});
t('a zip: packed, stored, with a note after it or bytes before it, folders passed over', () => {
  assert.strictEqual(inn(zip([['d/', B('')], ['d/a.txt', page]])), 'zip:d/a.txt'); assert.strictEqual(inn(zip([['a', page, { how: 0 }]], { comment: 'PK\x05\x06 and a note that goes on for longer than that' })), 'zip:a'); assert.strictEqual(inn(Buffer.concat([zip([['a', page]], { front: 'PK\x03\x04 in front ' })])), 'zip:a');
  assert.deepStrictEqual(shut(zip([['d/', B(''), { flags: 1 }], ['a', page]])), []); assert.deepStrictEqual(U.read(zip([])).shut, []); assert.strictEqual(inn(zip([['w/document.xml', B('<w:t>' + KEY.slice(0, 6) + '</w:t><w:t>' + KEY.slice(6) + '</w:t>')]])), 'zip:w/document.xml>tags');
});
t('a zip: each part that will not open is named, and the others are still read', () => {
  const r = zip([['locked', page, { flags: 1 }], ['odd', page, { how: 14 }], ['bad', page, { sum: 1 }], ['long', page, { full: 3 }], ['fine', page]]);
  assert.deepStrictEqual(shut(r), ['zip:locked>a locked file', "zip:odd>a packing it doesn't know", "zip:bad>wouldn't open", "zip:long>wouldn't open"]); assert.strictEqual(inn(r), 'zip:fine');
  assert.deepStrictEqual(shut(zip([['a', page]]).subarray(0, 80)), ["zip>wouldn't open"]); assert.deepStrictEqual(shut(zip([['a', page]], { count: 2 })), ["zip>wouldn't open"]); assert.deepStrictEqual(shut(zip([['a', page]], { count: 65535 })), ['zip>a zip too large for it']);
});
t('a tar: a file, one under a long name of either kind, links passed over, cut short or damaged', () => {
  assert.strictEqual(inn(tar([['a.txt', page]])), 'tar:a.txt'); assert.strictEqual(inn(tar([['b', page, '0', 'under/here']])), 'tar:under/here/b'); assert.strictEqual(inn(tar([['x', B('long/name.txt\0'), 'L'], ['cut', page]])), 'tar:long/name.txt'); assert.strictEqual(inn(tar([['x', B('20 path=pax/name.txt\n'), 'x'], ['cut', page]])), 'tar:pax/name.txt');
  assert.strictEqual(inn(tar([['x', B('long\0'), 'L'], ['one', B('nothing')], ['two', page]])), 'tar:two'); assert.deepStrictEqual(U.read(tar([['l', B(''), '2'], ['d', B(''), '5']])).readings.length, 1);
  const c = tar([['a', page]]); assert.deepStrictEqual(shut(c.subarray(0, 540)), ['tar>cut short']); assert.strictEqual(inn(c.subarray(0, 512 + page.length)), 'tar:a'); assert.deepStrictEqual(shut(c.subarray(0, 512 + 512 + 100)), []); const bad = B(c); bad[0] ^= 1; assert.deepStrictEqual(shut(bad), ["tar>wouldn't open"]);
});
t('one inside another, as deep as asked, and what is deeper is named', () => {
  const two = B(zlib.gzipSync(tar([['a.html', B('<b>' + KEY + '</b>')]])).toString('base64')); assert.strictEqual(inn(two), 'base64>gzip>tar:a.html>tags'); assert.strictEqual(inn(two, { deepest: 2 }), 'base64>gzip>tags'); assert.deepStrictEqual(shut(two, { deepest: 2 }), ['base64>gzip>wrapped deeper than it will look']);
  assert.deepStrictEqual(shut(B('x ' + page.toString('base64')), { deepest: 0 }), ['base64>wrapped deeper than it will look']); assert.deepStrictEqual(shut(zlib.gzipSync(page), { deepest: 0 }), ['wrapped deeper than it will look']); let b = page; for (let k = 0; k < 8; k++) b = zlib.gzipSync(b); assert.strictEqual(at(b, { deepest: 8 }), Array(8).fill('gzip').join('>'));
});
t('it opens no more than it was told, and says when it stopped', () => {
  const bomb = zlib.gzipSync(Buffer.alloc(3e6)); assert.deepStrictEqual(shut(bomb, { most: 1000 }), ['gzip>more than it will open']); const bent = B(bomb); bent[bent.length - 6] ^= 1; assert.deepStrictEqual(shut(bent, { most: 1000 }), ['gzip>more than it will open']);   // it stops there, and never reaches the damage
  assert.strictEqual(at(zlib.gzipSync(page), { most: page.length }), 'gzip'); assert.strictEqual(at(zlib.gzipSync(page), { most: page.length - 1 }), 'not all read');
  assert.deepStrictEqual(shut(zip([['a', page], ['b', page]]), { most: page.length }), ['zip:b>more than it will open']); assert.deepStrictEqual(shut(B(page.toString('base64')), { most: 5 }), ['base64>more than it will open']);
});
t('every kind it knows and leaves shut, on its own and inside a run', () => {
  const kinds = { '7z\xbc\xaf\x27\x1c': 'a 7z archive', 'Rar!\x1a\x07': 'a rar archive', '%PDF-': "a PDF's streams", BZh: 'a bzip2', '\xfd7zXZ\0': 'an xz', '\x28\xb5\x2f\xfd': 'a zstd', Salted__: 'something locked by openssl', 'age-encryption.org/v1': 'something locked by age' };
  for (const [sign, why] of Object.entries(kinds)) { const b = Buffer.concat([B(sign, 'latin1'), Buffer.alloc(30, 200)]); assert.deepStrictEqual(shut(b), [why]); assert.deepStrictEqual(shut(B('v: ' + b.toString('base64'))), ['base64>' + why]); }
});
t('nothing makes it slow or runs it out of room: a million letters of whatever a pattern would choke on', () => {
  const t0 = Date.now(); for (const s of ['+', '<', ' ', '&', '=\r', 'A', '%', '"', '\\', '1']) for (const end of ['', '!', '\nx']) { const r = U.read(B(s.repeat(1e6 / s.length) + end)); assert(r.ok); }
  assert(U.read(B('A'.repeat(20) + '"+'.repeat(3e5) + '!')).ok && U.read(B('A'.repeat(8e6))).ok); assert(Date.now() - t0 < 20000, 'took ' + (Date.now() - t0));
});
t('your own finder: the same find is said once, where it was first seen, and it must give a list', () => {
  const r = U.look(B(KEY + ' ' + B(KEY + ' and more').toString('base64')), find); assert.strictEqual(r.found.length, 1); assert.deepStrictEqual(r.found[0], { by: [], what: KEY }); assert.strictEqual(U.look(page, (s) => [{ letters: s.length }]).found.length, 2);
  for (const f of [() => 'x', () => null, () => [,]]) assert.strictEqual(U.look(page, f).law, 'finder'); assert.strictEqual(U.look(page, 'x').law, 'finder'); assert.throws(() => U.look(page, () => { throw new Error('yours'); }), /yours/);
});
t('each broken law by its name, and the caller\'s code never runs', () => {
  for (const b of [undefined, null, 'text', [1, 2], new Uint16Array(2), { length: 3 }]) assert.strictEqual(U.read(b).law, 'bytes'); for (const o of [null, 5, [], { deep: 1 }]) assert.strictEqual(U.read(page, o).law, 'options');
  for (const v of [-1, 9, 1.5, '3']) assert.strictEqual(U.read(page, { deepest: v }).law, 'deepest'); for (const v of [-1, 1073741825, null]) assert.strictEqual(U.read(page, { most: v }).law, 'most');
  let ran = 0; assert.strictEqual(U.read(page, Object.defineProperty({}, 'most', { get() { ran++; return 5; }, enumerable: true })).law, 'most'); assert.strictEqual(ran, 0); assert(U.read(new Uint8Array(0)).ok && U.read(page, {}).ok);
});
t('the same bytes give the same answer, and the file handed in is left as it was', () => { const b = zip([['a', page], ['b', B(page.toString('base64'))]]), was = B(b); assert.strictEqual(U.canonical(U.read(b)), U.canonical(U.read(b))); assert(b.equals(was)); assert(Object.isFrozen(U) && Object.isFrozen(U.LIMITS) && Object.isFrozen(U.WHY)); });
t('the command line: finds masked, --show, three exits, the list of readings, refusals and usage', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'unwrap-')), f = path.join(d, 'f'), run = (...a) => cp.spawnSync('node', [FILE, ...a], { encoding: 'utf8' });
  fs.writeFileSync(f, zlib.gzipSync(page)); let r = run('look', f, 'word_[A-Za-z0-9-]+'); assert.strictEqual(r.stdout, 'gzip: word\u2026 (' + KEY.length + ' letters)\nfound in 4 readings\n'); assert.strictEqual(r.status, 1); assert(!r.stdout.includes(KEY)); assert(run('look', f, 'word_[A-Za-z0-9-]+', '--show').stdout.includes('gzip: ' + KEY + '\n'));
  r = run('look', f, 'x{40}'); assert(r.status === 0 && r.stdout === 'nothing found in 4 readings\n'); r = run('read', f); assert.strictEqual(r.status, 0); assert.strictEqual(JSON.parse(r.stdout).readings.length, 4); assert(!r.stdout.includes(KEY)); assert(run('read', f, '--text').stdout.includes(KEY));
  fs.writeFileSync(f, zip([['a', page, { flags: 1 }]])); r = run('look', f, 'zz'); assert(r.status === 4 && r.stdout.startsWith('shut: zip:a, a locked file\nnot all read in ')); assert.strictEqual(run('read', f).status, 4); r = cp.spawnSync('node', [FILE, 'look', '-', 'th.s'], { input: 'on this line', encoding: 'utf8' }); assert(r.status === 1 && r.stdout.startsWith('as it stands: this'));
  assert(run('look', path.join(d, 'none'), 'x').status === 3 && run().status === 2 && run('look', f).status === 2 && run('look', f, '(').status === 2 && run('read').status === 2 && run('open', f).status === 2); r = run('--help'); assert(r.status === 0 && r.stdout.includes(U.EDGE)); fs.rmSync(d, { recursive: true });
});
t('in a browser it joins window.ForestGifts', () => { const w = {}; new Function('window', 'module', 'require', fs.readFileSync(FILE, 'utf8').replace(/^#!.*/, ''))(w, undefined, undefined); assert(w.ForestGifts.unwrap.read(page).ok); });
t('the edge is the one the README prints', () => assert(fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8').replace(/\s+/g, ' ').includes(U.EDGE)));
console.log(n + '/27' + (process.exitCode ? '' : ' ok'));
if (n !== 27) process.exitCode = 1;
