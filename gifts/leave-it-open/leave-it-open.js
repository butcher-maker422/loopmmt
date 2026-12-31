#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// leave-it-open — every way of breaking a page's program, tried against your browser tests without starting the browser again.
//
// In your test file, where a page is opened, and where the tests are run:
//
//   const { dress, tries } = require('./leave-it-open.js');
//   await dress(context);                          a new Playwright context, before its first page
//   const got = await tries({ breaks, root, tests: [{ name, run }] });
//
//   breaks   {"file": "app/menu.js", "faults": [{id, find, replace, why}, ...]}: the script your page loads, and what to do to it. `find` is in it once
//   root     the folder `file` is in
//   tests    run() opens its own context, and gives back true if the test passes. Anything else, or a throw, and it doesn't
//   asks     which address is that script's: a pattern, if the file's own name isn't enough
//   wait     how long a test may take: 60000. atOnce  how many go on at one time: 4. say  told a line as each is tried
//
//   got      {noticed: [id], late: [id], missed: [id], by: {id: the test's name}, broken: null, or why nothing could be tried}
//            late: only the clock noticed, which may be a page that never comes back
//
// EDGE: leave-it-open works with Playwright, and breaks one script your page loads by name; it does NOT open a browser for you, write the breaks, or change your file.
//
// MIT License. No dependencies: Playwright is yours. It reads the one script, and writes nothing.
'use strict';
const fs = require('fs'), path = require('path'), { AsyncLocalStorage } = require('async_hooks');
const now = new AsyncLocalStorage(), VERSION = 'v1';

// Whichever test is asking, its pages get the program with that test's break in it. With no break about, this does nothing, so it can stay in the file
async function dress(context) {
  const f = now.getStore(); if (!f) return; f.open.push(context);
  await context.route(f.asks, (r) => { f.saw.handed = true; return r.fulfill({ status: 200, contentType: 'text/javascript', body: f.text }); });
}
// broken(program, break) -> the program with that one thing wrong
function broken(src, b) {
  if (!b || typeof b.id !== 'string' || typeof b.find !== 'string' || typeof b.replace !== 'string' || !b.find) throw new Error('a break needs an id, a find and a replace');
  const at = src.indexOf(b.find); if (at < 0 || src.indexOf(b.find, at + 1) >= 0) throw new Error(b.id + ': what it looks for is in the file ' + (at < 0 ? 'nowhere' : 'more than once'));
  return src.slice(0, at) + b.replace + src.slice(at + b.find.length);
}
// one test, once: 'passed', 'failed', or 'late'
async function ask(test, what, wait) {
  let timer; const late = new Promise((r) => { timer = setTimeout(r, wait, 'late'); }), f = { open: [], asks: what.asks, text: what.text, saw: what };
  const run = now.run(f, async () => { try { return (await test.run()) === true ? 'passed' : 'failed'; } catch (e) { return 'failed'; } });
  try { return await Promise.race([run, late]); } finally { clearTimeout(timer); await Promise.all(f.open.map(shut)); }
}
// A page may be going round for ever, and its browser says when it's gone. Nobody waits more than four seconds to hear
const shut = (context) => Promise.race([context.close().catch(() => {}), new Promise((r) => { setTimeout(r, 4000).unref(); })]);
async function tries(o) {
  const say = o.say || (() => {}), wait = o.wait || 60000, atOnce = o.atOnce || 4, out = { noticed: [], late: [], missed: [], by: {}, broken: null }, stop = (why) => Object.assign(out, { broken: why });
  const src = fs.readFileSync(path.join(o.root || '.', o.breaks.file), 'utf8'), asks = o.asks || new RegExp('/' + path.basename(o.breaks.file).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\?.*)?$'), rows = o.breaks.faults.map((b) => ({ b, text: broken(src, b) }));
  if (!rows.length) throw new Error('there are no breaks in the list'); if (new Set(rows.map((r) => r.b.id)).size !== rows.length) throw new Error('two breaks have one name'); if (!o.tests.length) throw new Error('there are no tests');
  const score = new Map(o.tests.map((t) => [t, { found: 0, ms: 1 }])), each = async (list, fn) => { const left = list.slice(); await Promise.all(Array.from({ length: atOnce }, async () => { while (left.length) await fn(left.shift()); })); };
  // with nothing wrong every test has to pass, or a break gets the blame for what was already broken
  const plain = { asks, text: src }, red = [];
  await each(o.tests, async (t) => { const at = Date.now(), first = await ask(t, plain, wait); score.get(t).ms = Math.max(1, Date.now() - at); if (first === 'passed') return; const again = await ask(t, plain, wait); if (again !== 'passed') red.push(t.name + (again === 'late' ? ' (still going)' : '')); });
  if (red.length) return stop('with nothing broken, these fail: ' + red.join(', ')); if (!plain.handed) return stop('no test opened a page that asked for ' + o.breaks.file);
  // breaks come in the order they stand in the program, so whatever noticed the last few will likely notice the next. Best first: what it's found lately, for the time it takes
  const worth = (t) => (score.get(t).found + 0.05) / score.get(t).ms, says = new Map(), blind = [];
  await each(rows, async ({ b, text }) => {
    const f = { asks, text }; let who = null, how = 'missed';
    for (const t of o.tests.slice().sort((x, y) => worth(y) - worth(x))) { const first = await ask(t, f, wait); if (first === 'passed') continue; const again = await ask(t, f, wait); if (again !== 'passed') { how = again === 'late' ? 'late' : 'noticed'; who = t; break; } }      // twice running, since once can be a busy computer
    if (!f.handed) { blind.push(b.id); return; } if (who) { const t = who; for (const s of score.values()) s.found *= 0.9; score.get(t).found += 1; out.by[b.id] = t.name; } says.set(b.id, how);
    say({ noticed: 'noticed  ', late: 'ran out  ', missed: 'GOT BY   ' }[how] + b.id + (b.why ? ' · ' + b.why : '') + (who ? ' · ' + who.name : ''));
  });
  if (blind.length) return stop('no page asked for the file with these in it: ' + blind.join(', ')); for (const { b } of rows) out[says.get(b.id)].push(b.id); return out;
}
module.exports = { VERSION, dress, tries, broken };
if (require.main === module) { const help = fs.readFileSync(__filename, 'utf8').split("\n'use strict'")[0].split('\n').slice(2).map((l) => l.replace(/^\/\/ ?/, '')).join('\n') + '\n', asked = process.argv.length === 3 && process.argv[2] === '--help'; (asked ? process.stdout : process.stderr).write(help); process.exitCode = asked ? 0 : 2; }
