#!/usr/bin/env node
// SPDX-License-Identifier: MIT
'use strict';
/* changeover on real files: owners, modes, links, a run killed for real, and the command line. The steps are proved in plumb/. */
const { test } = require('node:test'), assert = require('node:assert'), cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const FILE = path.join(__dirname, 'changeover.js'), G = require(FILE), root = process.getuid() === 0;
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'changeover-test-')), read = (f) => fs.readFileSync(f, 'utf8');
const go = (at, fresh, plumb = () => true, square = () => true) => G.changeover({ fresh: Buffer.from(fresh), square, plumb, hold: G.place(at) });
const cli = (...a) => { const r = cp.spawnSync(process.execPath, [FILE, ...a], { encoding: 'utf8' }); return [r.status, r.stdout, r.stderr]; };
function wall(older = 'one') { const d = dir(), at = path.join(d, 'x'), fresh = path.join(dir(), 'new'); if (older !== null) fs.writeFileSync(at, older); fs.writeFileSync(fresh, 'two'); return { d, at, fresh, files: () => fs.readdirSync(d) }; }

test('the older one is beside it while the reader reads, and gone afterwards', () => {
  const w = wall(); let during;
  assert.deepStrictEqual(go(w.at, 'two', () => { during = [read(w.at), read(`${w.at}.brace`)]; return true; }), { up: true, standing: 'new', at: null, why: null, mended: null });
  assert.deepStrictEqual([during, read(w.at), w.files()], [['two', 'one'], 'two', ['x']]);
});
test('it goes up in one piece: whoever had it open keeps the older one, whole', () => {
  const w = wall(), fd = fs.openSync(w.at, 'r'); assert.ok(go(w.at, 'two').up); assert.strictEqual(fs.readFileSync(fd, 'utf8'), 'one'); fs.closeSync(fd);
});
test('the mode is the older one\'s, up or put back; the first one ever is closed to others unless you say', () => {
  for (const good of [true, 'no']) { const w = wall(); fs.chmodSync(w.at, 0o640); go(w.at, 'two', () => good); assert.strictEqual(fs.statSync(w.at).mode & 0o777, 0o640); }
  const a = wall(null), b = wall(null); go(a.at, 'two'); G.changeover({ fresh: Buffer.from('two'), square: () => true, plumb: () => true, hold: G.place(b.at, { mode: 0o644 }) });
  assert.deepStrictEqual([a, b].map((w) => fs.statSync(w.at).mode & 0o777), [0o600, 0o644]);
});
test('a mended place gets its mode back from the brace, when nothing was left standing', () => {
  const w = wall(null); fs.writeFileSync(`${w.at}.brace`, 'one'); fs.chmodSync(`${w.at}.brace`, 0o644);
  assert.strictEqual(go(w.at, 'two', () => true, () => 'no').mended, 'put back'); assert.deepStrictEqual([read(w.at), fs.statSync(w.at).mode & 0o777, w.files()], ['one', 0o644, ['x']]);
});
test('the owner is the older one\'s, and so is the brace\'s', { skip: !root && 'only root can give a file away' }, () => {
  const w = wall(); fs.chownSync(w.at, 4321, 4322); let brace;
  assert.ok(go(w.at, 'two', () => { brace = fs.statSync(`${w.at}.brace`); return true; }).up); const s = fs.statSync(w.at);
  assert.deepStrictEqual([s.uid, s.gid, brace.uid, brace.gid, brace.mode & 0o777], [4321, 4322, 4321, 4322, s.mode & 0o777]);
});
test('a link in the place, at the brace or at the temporary name is never followed', () => {
  const w = wall(null), victim = path.join(dir(), 'v'); fs.writeFileSync(victim, 'mine');
  fs.symlinkSync(victim, w.at); assert.deepStrictEqual([go(w.at, 'two').standing, read(victim)], ['unsure', 'mine']);
  const b = wall(); fs.symlinkSync(victim, `${b.at}.brace`); assert.deepStrictEqual([go(b.at, 'two').at, read(b.at), read(victim)], ['brace', 'one', 'mine']);
  const c = wall(); fs.symlinkSync(victim, `${c.at}.fresh`); assert.ok(go(c.at, 'two').up); assert.deepStrictEqual([read(c.at), read(victim), c.files()], ['two', 'mine', ['x']]);
});
test('a folder or a pipe in the place is not a file, and it does not wait on one', () => {
  const a = wall(null); fs.mkdirSync(a.at); assert.strictEqual(go(a.at, 'two').standing, 'unsure');
  const b = wall(null); cp.execFileSync('mkfifo', [b.at]); assert.match(go(b.at, 'two').why, /not a file/);
});
test('bytes are bytes', () => { const w = wall(), odd = Buffer.from([0, 255, 13, 10, 195, 40]); assert.ok(G.changeover({ fresh: odd, square: () => true, plumb: () => true, hold: G.place(w.at) }).up); assert.ok(fs.readFileSync(w.at).equals(odd)); });
test('a check says yes with true and nothing else', () => {
  for (const says of [undefined, null, 1, 'yes', {}, '']) { const w = wall(); assert.strictEqual(go(w.at, 'two', () => says).standing, 'old'); assert.strictEqual(go(w.at, 'two', () => true, () => says).at, 'square'); assert.strictEqual(read(w.at), 'one'); }
  const w = wall(); assert.match(go(w.at, 'two', () => { throw new Error('the reader fell over'); }).why, /fell over/);
});
test('with no brace it still puts the older one back, from memory', () => {
  const w = wall(), { take, put, clear } = G.place(w.at); let beside;
  const r = G.changeover({ fresh: Buffer.from('two'), square: () => true, plumb: () => { beside = w.files(); return 'no'; }, hold: { take, put, clear } }); assert.deepStrictEqual([r.standing, read(w.at), beside], ['old', 'one', ['x']]);
});
test('killed for real while it stands unread, the next run puts it right', () => {
  const w = wall(), r = cp.spawnSync(process.execPath, ['-e', `const g=require(${JSON.stringify(FILE)});g.changeover({fresh:Buffer.from('two'),square:()=>true,plumb:()=>process.kill(process.pid,'SIGKILL'),hold:g.place(${JSON.stringify(w.at)})})`]);
  assert.deepStrictEqual([r.signal, read(w.at), w.files()], ['SIGKILL', 'two', ['x', 'x.brace']]);
  const s = go(w.at, 'three', () => read(w.at) !== 'two' || 'no', () => 'no'); assert.deepStrictEqual([s.mended, s.standing, read(w.at), w.files()], ['put back', 'old', 'one', ['x']]);
});
test('from a shell: the check gets each path in turn, and the exits say who is standing', () => {
  const w = wall(), log = path.join(dir(), 'log');
  assert.deepStrictEqual(cli('--reads', `echo >>'${log}'`, w.fresh, w.at).slice(0, 2), [0, 'the new one is up\n']);
  const x = wall(), seen = path.join(dir(), 'seen'); const reads = path.join(dir(), 'reads.sh'); fs.writeFileSync(reads, `echo "$1" >> '${seen}'\n`);
  assert.strictEqual(cli('--reads', `sh '${reads}'`, x.fresh, x.at)[0], 0); assert.deepStrictEqual(read(seen).trim().split('\n'), [x.fresh, x.at]);
  const y = wall(); assert.deepStrictEqual(cli('--reads', 'true', '--stands', 'echo it leans; false', y.fresh, y.at).slice(0, 2), [1, 'the older one stands: plumb: it leans\n']); assert.strictEqual(read(y.at), 'one');
  const z = wall(null); fs.mkdirSync(z.at); assert.strictEqual(cli('--reads', 'true', z.fresh, z.at)[0], 3);
});
test('a path with spaces and quotes in it is one path', () => { const d = dir(), at = path.join(d, `a 'b" $(c)`), fresh = path.join(d, 'n w'); fs.writeFileSync(fresh, 'two'); assert.strictEqual(cli('--reads', 'grep -q two', fresh, at)[0], 0); assert.strictEqual(read(at), 'two'); });
test('a check that never answers said no', () => { const w = wall(), r = cli('--reads', 'true', '--stands', 'sleep 30; true', '--wait', '1', w.fresh, w.at); assert.deepStrictEqual([r[0], read(w.at)], [1, 'one']); assert.match(r[1], /no answer in 1 seconds/); });
test('bad usage touches nothing, and says what was wrong', () => {
  const w = wall(); for (const a of [[], [w.fresh, w.at], ['--reads', 'true', w.fresh], ['--reads', '', w.fresh, w.at], ['--reads', 'true', '--stands', ' ', w.fresh, w.at], ['--reads', 'true', '--wait', 'soon', w.fresh, w.at], ['--reads', 'true', '--wait', '0', w.fresh, w.at], ['--reads', 'true', '--loud', w.fresh, w.at], ['--reads', 'true', `${w.fresh}x`, w.at], ['--reads', 'true', w.at, w.at], ['--reads', 'true', `${w.at}.brace`, w.at], [w.fresh, w.at, '--reads']]) { const r = cli(...a); assert.deepStrictEqual([r[0], r[1]], [2, ''], a.join(' ')); assert.match(r[2], /^changeover: \S/); }
  assert.deepStrictEqual([read(w.at), w.files()], ['one', ['x']]);
  for (const f of [`${w.at}.brace`, `${w.at}.fresh`]) { fs.writeFileSync(f, 'three'); assert.strictEqual(cli('--reads', 'true', f, w.at)[0], 2); assert.deepStrictEqual([read(w.at), read(f)], ['one', 'three']); fs.rmSync(f); }
});
test('its own checks pass, and --help carries the edge', () => { assert.deepStrictEqual(cli('--selftest').slice(0, 2), [0, 'GREEN: 7 of 7\n']); const h = cli('--help'); assert.strictEqual(h[0], 0); assert.match(h[1], /Edge: changeover puts the older copy back, and can't take back what somebody read in between\./); });
