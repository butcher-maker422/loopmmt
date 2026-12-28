#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_plat-camera — the plat-camera gift's battery. Node's assert, child_process, crypto, zlib and vm only.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const vm = require('vm');

const FILE = path.join(__dirname, 'plat-camera.js');
const C = require(FILE);
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; process.stdout.write(`FAIL ${name}: ${e.message}\n`); } }
const clone = (v) => JSON.parse(JSON.stringify(v));

// A two-face picture in iso-sink's grammar: a grass diamond over a soil parallelogram (iso-sink's own colours).
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -2 20 20" width="20" height="20" shape-rendering="crispEdges">\n'
  + '<g data-cell="0,0">\n'
  + '<polygon points="0,0 8,4 0,8 -8,4" fill="#6f9a4f"/>\n'
  + '<polygon points="-8,4 0,8 0,16 -8,12" fill="#7a5a3a"/>\n'
  + '</g>\n</svg>\n';
const STAMP = { lot: 'quarter-acre-7', log: 12, eye: { turn: 0, cut: null, window: null, scale: 2 }, weather: 'weather like Maine' };

// PNG reader for the battery: chunks, tEXt, and the pixels (inflated with node's zlib, a second decoder)
function readPng(buf) {
  assert.deepStrictEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = []; let o = 8;
  while (o < buf.length) {
    const n = buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8), data = buf.subarray(o + 8, o + 8 + n);
    assert.strictEqual(buf.readUInt32BE(o + 8 + n), C.crc32(buf.subarray(o + 4, o + 8 + n)), 'crc ' + type);
    chunks.push({ type, data }); o += 12 + n;
  }
  const ih = chunks[0].data, W = ih.readUInt32BE(0), H = ih.readUInt32BE(4);
  const raw = zlib.inflateSync(Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)));
  const px = (x, y) => { const at = y * (W * 3 + 1) + 1 + x * 3; return [raw[at], raw[at + 1], raw[at + 2]]; };
  const text = {};
  for (const c of chunks.filter((c) => c.type === 'tEXt')) { const z = c.data.indexOf(0); text[c.data.toString('latin1', 0, z)] = c.data.toString('latin1', z + 1); }
  return { W, H, types: chunks.map((c) => c.type), text, px, raw };
}
const shot = (svg, st, o) => { const r = C.shoot(svg, st, o); assert.ok(r.ok, JSON.stringify(r)); return Buffer.from(r.png); };

// ---- the picture ---------------------------------------------------------------------------------------------------
t('size: the view times the scale', () => { const p = readPng(shot(SVG, STAMP)); assert.deepStrictEqual([p.W, p.H], [40, 40]); });
t('pixels: centres inside a face take its colour; outside, the background', () => {
  const p = readPng(shot(SVG, STAMP));
  assert.deepStrictEqual(p.px(20, 12), [0x6f, 0x9a, 0x4f]);      // the diamond's middle (view 0,4)
  assert.deepStrictEqual(p.px(8, 24), [0x7a, 0x5a, 0x3a]);       // the soil side (view -6,10)
  assert.deepStrictEqual(p.px(0, 0), [255, 255, 255]);
  assert.deepStrictEqual(p.px(39, 39), [255, 255, 255]);
});
t('pixels: a polygon later in paint order paints over an earlier one', () => {
  const svg = SVG.replace('</g>\n</svg>', '<polygon points="-8,4 8,4 8,6 -8,6" fill="#112233"/>\n</g>\n</svg>');
  assert.deepStrictEqual(readPng(shot(svg, STAMP)).px(20, 14), [0x11, 0x22, 0x33]);   // view (0, 5)
});
t('coverage: the diamond\'s pixel count is exact at scale 1 and grows with the square of the scale', () => {
  const count = (scale) => { const s = clone(STAMP); s.eye.scale = scale; const p = readPng(shot(SVG, s));
    let n = 0; for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) if (p.px(x, y).join() === '111,154,79') n++; return n; };
  assert.strictEqual(count(1), 64);                               // a 16 x 8 diamond holds 64 unit centres
  assert.strictEqual(count(2), 256);
  assert.strictEqual(count(3), 576);
});
t('background: a declared colour', () => { assert.deepStrictEqual(readPng(shot(SVG, STAMP, { bg: '#203040' })).px(0, 0), [0x20, 0x30, 0x40]); });
t('png: IHDR, three tEXt, IDAT, IEND — no eXIf, no iTXt, nothing else', () => {
  assert.deepStrictEqual(readPng(shot(SVG, STAMP)).types, ['IHDR', 'tEXt', 'tEXt', 'tEXt', 'IDAT', 'IEND']);
});
t('png: stored deflate inflates to the rows, each with filter 0', () => {
  const p = readPng(shot(SVG, STAMP));
  assert.strictEqual(p.raw.length, 40 * (40 * 3 + 1));
  for (let y = 0; y < 40; y++) assert.strictEqual(p.raw[y * 121], 0);
});
t('png: a picture past 65,535 raw bytes spans several stored blocks and still inflates whole', () => {
  const svg = SVG.replace('viewBox="-10 -2 20 20" width="20" height="20"', 'viewBox="-10 -2 200 200" width="200" height="200"');
  const p = readPng(shot(svg, STAMP));
  assert.strictEqual(p.raw.length, 400 * (400 * 3 + 1));
});

// ---- the stamp -----------------------------------------------------------------------------------------------------
t('stamp: the quiet line and the stamp itself, as text', () => {
  const p = readPng(shot(SVG, STAMP));
  assert.strictEqual(p.text.Software, 'The Plat (plat-camera v1)');
  assert.strictEqual(p.text.Description, 'Made in The Plat · lot quarter-acre-7 · moment 12 · weather like Maine');
  assert.deepStrictEqual(JSON.parse(p.text['plat-stamp']), Object.assign(clone(STAMP), { sky: '#ffffff' }));
});
const refusals = [
  ['stamp-missing', (s) => undefined],
  ['stamp-missing (null)', (s) => null],
  ['stamp-bad (an extra field: no place for coordinates)', (s) => Object.assign(s, { gps: '43.66,-70.25' })],
  ['stamp-bad (a field missing)', (s) => { delete s.weather; return s; }],
  ['stamp-bad (lot with a space)', (s) => Object.assign(s, { lot: 'my lot' })],
  ['stamp-bad (log negative)', (s) => Object.assign(s, { log: -1 })],
  ['stamp-bad (turn 4)', (s) => { s.eye.turn = 4; return s; }],
  ['stamp-bad (cut a float)', (s) => { s.eye.cut = 1.5; return s; }],
  ['stamp-bad (window short)', (s) => { s.eye.window = [0, 0]; return s; }],
  ['stamp-bad (window of zero cells)', (s) => { s.eye.window = [0, 0, 0]; return s; }],
  ['stamp-bad (scale 0)', (s) => { s.eye.scale = 0; return s; }],
  ['stamp-bad (scale 17)', (s) => { s.eye.scale = 17; return s; }],
  ['stamp-bad (an extra eye field)', (s) => { s.eye.lat = 1; return s; }],
  // kills: the stamp's closed key set compared as one joined string, so a key holding a comma passes as two
  ['stamp-bad (a key holding a comma is not two keys, with the two inherited)', (s) => {
    const o = Object.create({ log: s.log, lot: s.lot });
    Object.assign(o, { eye: s.eye, weather: s.weather, 'log,lot': 0 });
    return o;
  }],
  ['stamp-bad (weather not ASCII words)', (s) => Object.assign(s, { weather: 'weather like Maïne' })],
];
for (const [name, fn] of refusals) {
  t('refused: ' + name, () => {
    const r = C.shoot(SVG, fn(clone(STAMP)));
    assert.deepStrictEqual(r, { ok: false, reason: name.split(' ')[0] });
  });
}
t('refused: a coordinate pair inside the weather words', () => {
  assert.deepStrictEqual(C.shoot(SVG, Object.assign(clone(STAMP), { weather: 'weather at 43.66, -70.25' })), { ok: false, reason: 'stamp-has-coordinates' });
});
t('refused: bg not lowercase #rrggbb', () => { assert.deepStrictEqual(C.shoot(SVG, STAMP, { bg: '#FFFFFF' }), { ok: false, reason: 'bg-bad' }); });
for (const [name, svg] of [
  ['an attribute iso-sink never writes', SVG.replace('<polygon', '<polygon class="x"')],
  ['a point past a hundredth', SVG.replace('points="0,0', 'points="0.505,0')],
  ['a hundredth with a zero on its end', SVG.replace('points="0,0', 'points="0.50,0')],
  ['an uppercase colour', SVG.replace('#6f9a4f', '#6F9A4F')],
  ['a polygon outside a group', SVG.replace('<g data-cell="0,0">\n', '')],
  ['a truncated file', SVG.slice(0, -7)],
  ['a viewBox that disagrees with its width', SVG.replace('width="20"', 'width="21"')],
  ['not a string', 42],
]) t('refused: svg-not-iso-sink (' + name + ')', () => { assert.deepStrictEqual(C.shoot(svg, STAMP), { ok: false, reason: 'svg-not-iso-sink' }); });
t('refused: over-resolution past 4,096 pixels a side', () => {
  const svg = SVG.replace('viewBox="-10 -2 20 20" width="20" height="20"', 'viewBox="-10 -2 300 300" width="300" height="300"');
  const s = clone(STAMP); s.eye.scale = 14;
  assert.deepStrictEqual(C.shoot(svg, s), { ok: false, reason: 'over-resolution' });
});
t('order: the stamp is read before the background, the background before the picture', () => {
  assert.deepStrictEqual(C.shoot(42, null, { bg: 'x' }), { ok: false, reason: 'stamp-missing' });
  assert.deepStrictEqual(C.shoot(42, STAMP, { bg: 'x' }), { ok: false, reason: 'bg-bad' });
});

// ---- spans: ppm-raster's own primitives ----------------------------------------------------------------------------
t('spans: a header and one hline per painted run, in paint order', () => {
  const r = C.spans(SVG, STAMP);
  assert.ok(r.ok);
  assert.deepStrictEqual(JSON.parse(r.lines[0]), { w: 40, h: 40, bg: [255, 255, 255] });
  const first = JSON.parse(r.lines[1]);
  assert.strictEqual(first.kind, 'hline'); assert.deepStrictEqual(first.rgb, [0x6f, 0x9a, 0x4f]);
});
t('spans: painting the runs gives the PNG\'s pixels', () => {
  const r = C.spans(SVG, STAMP), p = readPng(shot(SVG, STAMP));
  const head = JSON.parse(r.lines[0]), g = [];
  for (let i = 0; i < head.w * head.h; i++) g.push(head.bg.join());
  for (const l of r.lines.slice(1)) { const h = JSON.parse(l); for (let k = 0; k < h.len; k++) g[h.y * head.w + h.x + k] = h.rgb.join(); }
  for (let y = 0; y < head.h; y++) for (let x = 0; x < head.w; x++) assert.strictEqual(g[y * head.w + x], p.px(x, y).join());
});

// ---- purity --------------------------------------------------------------------------------------------------------
t('determinism: the same picture and stamp give the same bytes', () => { assert.ok(shot(SVG, STAMP).equals(shot(SVG, clone(STAMP)))); });
t('the stamp is part of the bytes: another moment is another photograph', () => {
  assert.ok(!shot(SVG, STAMP).equals(shot(SVG, Object.assign(clone(STAMP), { log: 13 }))));
});
t('the caller\'s stamp is never touched', () => { const s = clone(STAMP); shot(SVG, s); assert.deepStrictEqual(s, STAMP); });
t('crc32 and adler32 match the published check values', () => {
  assert.strictEqual(C.crc32(Buffer.from('123456789')), 0xcbf43926);
  assert.strictEqual(C.adler32(Buffer.from('Wikipedia')), 0x11e60398);
});

// ---- the CLI -------------------------------------------------------------------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cam-'));
const photo = path.join(tmp, 'photo.json');
fs.writeFileSync(photo, JSON.stringify({ svg: SVG, stamp: STAMP }));
const run = (args) => spawnSync(process.execPath, [FILE, ...args], { maxBuffer: 1 << 26 });
t('cli shoot: the PNG on stdout is the module\'s bytes', () => { const r = run(['shoot', photo]); assert.strictEqual(r.status, 0); assert.ok(r.stdout.equals(shot(SVG, STAMP))); });
t('cli shoot --out writes the file; --hash is its sha256', () => {
  const out = path.join(tmp, 'p.png'); assert.strictEqual(run(['shoot', photo, '--out', out]).status, 0);
  const want = require('crypto').createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  assert.strictEqual(run(['shoot', photo, '--hash']).stdout.toString().trim(), want);
});
t('cli: a big photograph passes a pipe whole (past 64 KiB)', () => {
  const big = SVG.replace('viewBox="-10 -2 20 20" width="20" height="20"', 'viewBox="-10 -2 200 200" width="200" height="200"');
  const f = path.join(tmp, 'big.json'); fs.writeFileSync(f, JSON.stringify({ svg: big, stamp: STAMP }));
  const r = spawnSync('sh', ['-c', `"${process.execPath}" "${FILE}" shoot "${f}" | cat`], { maxBuffer: 1 << 26 });
  assert.ok(r.stdout.length > 65536, String(r.stdout.length)); assert.ok(r.stdout.equals(shot(big, STAMP)));
});
t('cli spans: ppm-raster JSONL', () => { assert.strictEqual(run(['spans', photo]).stdout.toString().split('\n')[0], '{"w":40,"h":40,"bg":[255,255,255]}'); });
t('cli refusals: exit 3, one JSON line on stderr, nothing on stdout', () => {
  const bad = path.join(tmp, 'bad.json'); fs.writeFileSync(bad, JSON.stringify({ svg: SVG }));
  let r = run(['shoot', bad]); assert.strictEqual(r.status, 3); assert.strictEqual(r.stdout.length, 0);
  assert.deepStrictEqual(JSON.parse(r.stderr), { ok: false, reason: 'stamp-missing' });
  fs.writeFileSync(bad, 'null'); r = run(['shoot', bad]);
  assert.deepStrictEqual(JSON.parse(r.stderr), { ok: false, reason: 'photo-not-object' });
  fs.writeFileSync(bad, '{x'); r = run(['shoot', bad]);
  assert.deepStrictEqual(JSON.parse(r.stderr), { ok: false, reason: 'photo-unreadable' });
});
t('cli usage: exit 2; --help names the edge', () => {
  assert.strictEqual(run([]).status, 2); assert.strictEqual(run(['develop', photo]).status, 2);
  assert.strictEqual(run(['shoot', photo, '--out']).status, 2);   // read 1 #6: --out with no file is usage
  const h = run(['--help']); assert.strictEqual(h.status, 0); assert.ok(h.stdout.toString().includes(C.EDGE));
});

// ---- the covenant --------------------------------------------------------------------------------------------------
const src = fs.readFileSync(FILE, 'utf8');
const lib = src.slice(0, src.indexOf('// ---- CLI'));
t('the module half reads no clock, randomness, file, network or require', () => {
  for (const bad of ['Date', 'Math.random', 'performance', 'require(', 'process.', 'setTimeout', 'fet' + 'ch(']) assert.ok(!lib.includes(bad), bad);
});
t('the printed edge is in the file; the CLI never ends the process early', () => {
  assert.ok(src.includes(C.EDGE.split(';')[0])); assert.ok(!/process\.exit\(/.test(src));
});
t('the browser attach', () => {
  const ctx = { window: {}, Uint8Array, Uint32Array }; vm.createContext(ctx); vm.runInContext(src.replace(/^#!.*\n/, ''), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['plat-camera'].shoot, 'function');
});

// ---- Outside Read the-plat-plat-camera/1 (Codex, 20 Nov 2026): each finding's vector, held ----
const HDR = (vb, w, h) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="' + w + '" height="' + h + '" shape-rendering="crispEdges">\n';
const S1 = { lot: 'lot', log: 0, eye: { turn: 0, cut: null, window: null, scale: 1 }, weather: 'clear' };
const pxAt = (d, i, j) => [...d.px.slice((j * d.W + i) * 3, (j * d.W + i) * 3 + 3)];
t('read 1 #1: products past 2^53 stay exact (pixel (1,1) inside the big triangle is red)', () => {
  const svg = HDR('0 0 2 2', 2, 2) + '<g data-cell="0,0">\n<polygon points="-67000001,-67000001 67000002,67000002 67000002,-67000001" fill="#ff0000"/>\n</g>\n</svg>\n';
  const d = C.develop(svg, S1);
  assert.deepStrictEqual(pxAt(d, 1, 1), [255, 0, 0]);
  assert.deepStrictEqual(pxAt(d, 0, 0), [255, 0, 0]);
  assert.deepStrictEqual(pxAt(d, 0, 1), [255, 255, 255]);
});
t('read 1 #1: a header integer past 2^53 is refused, never rounded', () => {
  const svg = HDR('-9007199254740993 0 4 1', 4, 1) + '<g data-cell="0,0">\n<polygon points="-9007199254740991,0 -9007199254740989,0 -9007199254740989,1 -9007199254740991,1" fill="#ff0000"/>\n</g>\n</svg>\n';
  assert.deepStrictEqual(C.shoot(svg, S1), { ok: false, reason: 'svg-not-iso-sink' });
});
t('read 1 #1: a far but safe view origin paints the same pixels as the near one (the BigInt path)', () => {
  const far = 9007199254740000;
  const svg = HDR(far + ' 0 4 1', 4, 1) + '<g data-cell="0,0">\n<polygon points="' + (far + 2) + ',0 ' + (far + 4) + ',0 ' + (far + 4) + ',1 ' + (far + 2) + ',1" fill="#ff0000"/>\n</g>\n</svg>\n';
  const near = HDR('0 0 4 1', 4, 1) + '<g data-cell="0,0">\n<polygon points="2,0 4,0 4,1 2,1" fill="#ff0000"/>\n</g>\n</svg>\n';
  assert.deepStrictEqual([...C.develop(svg, S1).px], [...C.develop(near, S1).px]);
});
t('read 1 #1: the exact path rounds span ends as the fast path does (slanted edges, far origin, scale 3)', () => {
  const far = 9007199254740000, st = Object.assign(clone(S1), { eye: { turn: 0, cut: null, window: null, scale: 3 } });
  const tri = (o) => HDR(o + ' 0 5 3', 5, 3) + '<g data-cell="0,0">\n<polygon points="' + [[0, 0], [5, 1], [1, 3]].map(([x, y]) => (o + x) + ',' + y).join(' ') + '" fill="#ff0000"/>\n</g>\n</svg>\n';
  const a = C.develop(tri(0), st), b = C.develop(tri(far), st);
  assert.ok(a.ok && b.ok);
  assert.deepStrictEqual([...b.px], [...a.px]);
  assert.ok(a.runs.length > 3);
});
t('read 1 #1: the exact path agrees with a per-pixel BigInt crossing count (huge slanted polygon)', () => {
  const pts = [[-70000000, -70000001], [70000003, 70000000], [-70000000, 70000002]];
  const svg = HDR('0 0 6 4', 6, 4) + '<g data-cell="0,0">\n<polygon points="' + pts.map((p) => p.join(',')).join(' ') + '" fill="#ff0000"/>\n</g>\n</svg>\n';
  const st = Object.assign(clone(S1), { eye: { turn: 0, cut: null, window: null, scale: 2 } });
  const d = C.develop(svg, st);
  const P = pts.map(([x, y]) => [4n * BigInt(x), 4n * BigInt(y)]);
  let reds = 0;
  for (let j = 0; j < d.H; j++) for (let i = 0; i < d.W; i++) {
    const cx = BigInt(2 * i + 1), cy = BigInt(2 * j + 1);
    let n = 0;
    for (let k = 0; k < 3; k++) {
      const [x1, y1] = P[k], [x2, y2] = P[(k + 1) % 3];
      if ((y1 <= cy) === (y2 <= cy)) continue;
      // crossing x = x1 + (cy - y1)(x2 - x1)/(y2 - y1); counts when x > cx (the half-open rule)
      const num = x1 * (y2 - y1) + (cy - y1) * (x2 - x1), den = y2 - y1;
      if (den > 0n ? num > cx * den : num < cx * den) n++;
    }
    const want = n % 2 ? [255, 0, 0] : [255, 255, 255];
    assert.deepStrictEqual(pxAt(d, i, j), want, i + ',' + j);
    reds += n % 2;
  }
  assert.ok(reds > 0 && reds < d.W * d.H, 'the edge must cross the picture: ' + reds);
});
t('read 1 #2: no digit in the weather words, in any coordinate notation', () => {
  for (const w of ['45,-69', '45.0 -69.0', '45.0 N 69.0 W', 'grid 19T 0400000']) {
    assert.deepStrictEqual(C.checkStamp(Object.assign(clone(S1), { weather: w })), 'stamp-has-coordinates', w);
  }
  assert.strictEqual(C.checkStamp(Object.assign(clone(S1), { weather: 'weather like Maine' })), null);
});
t('read 1 #3: the sky is in the stamp record, so two skies give two records', () => {
  const a = readPng(shot(SVG, STAMP)), b = readPng(Buffer.from(C.shoot(SVG, STAMP, { bg: '#000000' }).png));
  assert.strictEqual(JSON.parse(a.text['plat-stamp']).sky, '#ffffff');
  assert.strictEqual(JSON.parse(b.text['plat-stamp']).sky, '#000000');
});
t('read 1 #4: a sparse window is refused through the API', () => {
  const s = clone(S1); s.eye.window = [, , 1];   // eslint-disable-line no-sparse-arrays
  assert.strictEqual(C.checkStamp(s), 'stamp-bad');
});
t('read 1 #5: every shape rule before the content rule', () => {
  assert.strictEqual(C.checkStamp(Object.assign(clone(S1), { eye: null, weather: 'at 45.0,-69.0' })), 'stamp-bad');
});

t('a shape whose points lie between whole ones covers exactly the pixels whose middles are inside it, at any scale', () => {
  // the same shape a hundred times as big in whole points, read at every hundredth pixel's middle by the old rule: counted here by hand in BigInt
  const P = [[-2.25, 0.5], [9.07, 4.31], [9.07, 5.44], [-2.25, 1.75]], svg = (pts) => SVG.split('\n')[0].replace('viewBox="-10 -2 20 20"', 'viewBox="-3 -2 14 11"').replace('width="20" height="20"', 'width="14" height="11"') + '\n<g data-cell="0,0">\n<polygon points="' + pts + '" fill="#ff0000"/>\n</g>\n</svg>\n';
  for (const scale of [1, 2, 5]) {
    const st = clone(STAMP); st.eye.scale = scale; const d = C.develop(svg(P.map((p) => p.join(',')).join(' ')), st); assert.ok(d.ok, d.reason); let reds = 0;
    const Q = P.map(([x, y]) => [BigInt(Math.round((x + 3) * 200)) * BigInt(scale), BigInt(Math.round((y + 2) * 200)) * BigInt(scale)]);
    for (let j = 0; j < d.H; j++) for (let i = 0; i < d.W; i++) { const cx = BigInt(2 * i + 1) * 100n, cy = BigInt(2 * j + 1) * 100n; let n = 0;
      for (let k = 0; k < 4; k++) { const [x1, y1] = Q[k], [x2, y2] = Q[(k + 1) % 4]; if ((y1 <= cy) === (y2 <= cy)) continue; const num = x1 * (y2 - y1) + (cy - y1) * (x2 - x1), den = y2 - y1; if (den > 0n ? num > cx * den : num < cx * den) n++; }
      const at = (j * d.W + i) * 3; assert.strictEqual(d.px[at + 1], n % 2 ? 0 : 255, scale + ' ' + i + ',' + j); reds += n % 2; }
    assert.ok(reds > 5, 'nothing painted');
  }
});
fs.rmSync(tmp, { recursive: true, force: true });
process.stdout.write(`${pass}/${pass + fail} passed\n`);
process.exitCode = fail ? 1 : 0;
