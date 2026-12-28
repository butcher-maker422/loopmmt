#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_what-a-site-leaves-behind.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./what-a-site-leaves-behind.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const F = (files, keep) => { const r = G.at(keep ? { files, keep } : { files }); delete r.ok; return r; };
t('it starts at the page and follows every name', () => { assert.deepStrictEqual(F({ 'index.html': '<script src="a.js"></script>', 'a.js': 'load("b.css")', 'b.css': 'body{background:url(c.png)}', 'c.png': null, 'old.js': '' }), { goes: ['a.js', 'b.css', 'c.png', 'index.html'], left: ['old.js'], kept: [], missing: [], stale: [] }); });
t('what’s asked for and isn’t there is named, with who asked', () => { assert.deepStrictEqual(F({ 'index.html': '<img src="gone.png"><a href="https://a.example/x.html">x</a><script src="//cdn.example/y.js"></script>' }).missing, [{ name: 'gone.png', by: 'index.html' }]); });
t('a name in a comment isn’t asking', () => { assert.deepStrictEqual(F({ 'index.html': '<!-- <img src="a.png"> --><script src="m.js"></script>', 'a.png': null, 'm.js': '// see "b.js"\nx(); /* "c.js" */ y("https://d.example/d.js")', 'b.js': '', 'c.js': '' }).left, ['a.png', 'b.js', 'c.js']); });
t('two that ask for each other don’t go round for ever', () => { assert.deepStrictEqual(F({ 'a.html': '<a href="b.html">', 'b.html': '<a href="a.html">' }).left, []); });
t('it says who asked first', () => { assert.strictEqual(G.walk({ 'x.html': '"a.js" "c.js"', 'a.js': '"c.js"', 'c.js': '' }).got.get('c.js'), 'x.html'); });
t('./a.js, /a.js?v=2 and a.js are one file', () => { assert.deepStrictEqual(F({ 'x.html': '<script src="./a.js"></script><script src="/b.js?v=2"></script>', 'a.js': '', 'b.js': '' }).left, []); });
t('a name with its folder left off is found', () => { assert.deepStrictEqual(F({ 'x.html': '<script>base + "lib/x.js"</script>', 'app/lib/x.js': '', 'app/other/x.js': '' }).left, ['app/other/x.js']); });
t('what you keep on purpose isn’t left behind, till a page asks for it', () => { const f = { 'x.html': '<img src="a.png">', 'a.png': null, 'license.txt': 'x' }; const r = F(f, { 'license.txt': 'the font needs it', 'a.png': 'not used yet' }); assert.deepStrictEqual([r.left, r.kept, r.stale], [[], ['license.txt'], ['a.png']]); });
t('a case is refused by name', () => { const f = { 'x.html': '' }; for (const [c, law] of [[null, 'case'], [{}, 'files'], [{ files: { a: 1 } }, 'files'], [{ files: f, keep: { 'y.js': 'z' } }, 'keep'], [{ files: f, keep: { 'x.html': ' ' } }, 'keep'], [{ files: { 'a.js': '' } }, 'no-page']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'what-a-site-leaves-behind')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'what-a-site-leaves-behind.js'), ...a], { encoding: 'utf8' });
  const good = {"files": {"index.html": "<script src=\"a.js\"></script><img src=\"cat.png\">", "a.js": "load('b.js')", "b.js": "", "old.js": ""}}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"files": {"a.js": ""}}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'no-page']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'what-a-site-leaves-behind.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['what-a-site-leaves-behind'].asks, typeof G.asks); });
console.log(bad ? bad + ' failed' : 'what-a-site-leaves-behind: all hold'); process.exit(bad ? 1 : 0);
