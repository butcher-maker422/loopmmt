#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* test_nothing-to-type.js — the battery. Run: node test_nothing-to-type.js   (exit 0 all pass, 1 on any failure) */
'use strict';
const assert = require('assert'); const { spawnSync } = require('child_process'); const path = require('path');
const G = require('./nothing-to-type.js'); const SELF = path.join(__dirname, 'nothing-to-type.js');
const kinds = (html) => { const a = G.look(html); return a.ok ? a.asks.map((x) => `${x.kind} ${x.tag}`) : a.reason; };
const T = [];
const t = (name, f) => T.push([name, f]);

t('a page with one button and nothing to type is clear', () => assert.deepStrictEqual(G.look('<!doctype html><title>Keep</title><p>One press.<form method="post"><button>Keep</button></form>'), { ok: true, clear: true, asks: [], elsewhere: [] }));
t('the word input in the text, in a comment, in a title or in an attribute is not an input', () => assert.deepStrictEqual(kinds('<title><input></title><!-- <input> --><p title="<input>">&lt;input&gt; a < b</p>'), []));
t('an input with no type, or one nobody has heard of, is typed in', () => assert.deepStrictEqual(kinds('<input><input type=banana><INPUT TYPE="Email"><input/type=url/>'), Array(4).fill('type input')));
t('pressed and carried ones are left alone', () => assert.deepStrictEqual(kinds('<input type=hidden><input type="SUBMIT"><input type=button><input type=reset><input type=image>'), []));
t('of two types on one tag the first counts', () => assert.deepStrictEqual([kinds('<input type=hidden type=text>'), kinds('<input type=text type=hidden>')], [[], ['type input']]));
t('a password is a secret, and so are a code from a text and a card, whatever the type says', () => assert.deepStrictEqual(kinds('<input type=password><input autocomplete="one-time-code"><input type=text autocomplete="section-a cc-number">'), Array(3).fill('secret input')));
t('a type written in references is read as a browser reads it', () => assert.deepStrictEqual(kinds('<input type="pass&#119;ord"><input type="pass&#x77;ord">'), ['secret input', 'secret input']));
t('a file and a choice are named for what they are', () => assert.deepStrictEqual(kinds('<input type=file><input type=checkbox><input type=date><select></select><textarea></textarea>'), ['file input', 'choose input', 'choose input', 'choose select', 'type textarea']));
t('anything made editable can be typed in', () => assert.deepStrictEqual(kinds('<p contenteditable><p contenteditable="plaintext-only"><p contenteditable=false><i style="-webkit-user-modify: read-write"><style>b{user-modify:read-write}</style>'), ['type p', 'type p', 'type i', 'type style']));
t('a box that only says it is one is one', () => assert.deepStrictEqual(kinds('<div role=textbox><div role="combobox list"><div role="button textbox">'), ['type div', 'type div']));
t('a script, a frame and a handler could add one, and are said', () => assert.deepStrictEqual(kinds('<script src=x></script><iframe src=y></iframe><img src=x onerror=z><object data=q></object>'), ['unseen script', 'unseen iframe', 'unseen img', 'unseen object']));
t('a script address is found however it is hidden', () => assert.deepStrictEqual(kinds('<a href="java&#9;script:x"><a href=" JavaScript&colon;x"><form action="javascript:x"><a href="/javascript:x">'), ['unseen a', 'unseen a', 'unseen form']));
t('a comment that ends at once hides nothing', () => assert.deepStrictEqual([kinds('<!--><input>-->'), kinds('<!---><input>-->'), kinds('<!-- a --!><input>'), kinds('<!x><input>'), kinds('</ x><input>')], Array(5).fill(['type input'])));
t('inside a drawing, a title holds tags', () => assert.deepStrictEqual(kinds('<svg><title><input></title></svg>'), ['type input']));
t('after a drawing, a style sheet with a comment mark in it hides nothing', () => assert.deepStrictEqual(kinds('<svg></svg><style><!-- </style><input>'), ['type input']));
t('what is shown when scripts are off is on the page, and so is a template', () => assert.deepStrictEqual(kinds('<noscript><input></noscript><template><input></template>'), ['type input', 'type input']));
t('a page that stops in the middle is no answer', () => assert.deepStrictEqual([kinds('<p>x<input type="'), kinds('<p><!-- x'), kinds('<script>x'), kinds('<style>x'), kinds(' '), kinds(null)], ['unfinished-tag', 'unfinished-comment', 'unfinished-tag', 'unfinished-tag', 'empty', 'not-a-string']));
t('it says where: the character and the line', () => { const [a] = G.look('<p>\n\n  <input>').asks; assert.deepStrictEqual(a, { at: 7, kind: 'type', line: 3, tag: 'input' }); });
t('style sheets it names are said to be unread, and count for nothing', () => assert.deepStrictEqual(G.look('<link rel="preload stylesheet" href="a.css"><link rel=icon href=b>'), { ok: true, clear: true, asks: [], elsewhere: ['a.css'] }));
t('ten thousand open brackets take no time to speak of', () => { const at = Date.now(); G.look('<'.repeat(200000) + '<p>'); G.look('<a '.repeat(50000) + '>'); assert.ok(Date.now() - at < 5000); });
t('the command says the same, and its exit code is the answer', () => {
  const run = (args, input) => spawnSync(process.execPath, [SELF, ...args], { input, encoding: 'utf8' });
  const a = run(['look', '-'], '<p>x</p>'); assert.deepStrictEqual([a.status, a.stdout], [0, '{"asks":[],"clear":true,"elsewhere":[],"ok":true}\n']);
  assert.deepStrictEqual([run(['look', '-'], '<input>').status, run(['look', '-'], '<input').status, run(['look', '/no/such/page']).status, run([]).status, run(['--help']).status], [3, 3, 2, 2, 0]);
  assert.ok(run(['--help']).stdout.includes(G.EDGE));
});
let bad = 0; for (const [name, f] of T) { try { f(); } catch (e) { bad += 1; process.stderr.write(`FAIL ${name}\n  ${String(e.message).split('\n').slice(0, 12).join('\n  ')}\n`); } }
process.stdout.write(`${T.length - bad}/${T.length} passed\n`); process.exitCode = bad ? 1 : 0;
