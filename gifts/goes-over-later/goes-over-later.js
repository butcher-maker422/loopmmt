#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// goes-over-later — what's still only here, what to send now, and when to try again.
//
//   node goes-over-later.js at CASE.json   CASE {"first": ms, "longest": ms, "most": size, "does": [["put", id, mark, size], ["go", now], ["got", now, "kept" | "away" | "stuck" | "none"]]}
//
// EDGE: goes-over-later keeps the list and the clock; it does NOT send anything or keep your things for you, and it can't tell that a server lost what it said it kept.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'goes-over-later keeps the list and the clock; it does NOT send anything or keep your things for you, and it can\'t tell that a server lost what it said it kept.';
const HELP = 'goes-over-later' + ' ' + VERSION + ' — what\'s still only here, what to send now, and when to try again.' + '\n\n  node goes-over-later.js at CASE.json\n\nCASE   ' + '{"first": ms, "longest": ms, "most": size, "does": [["put", id, mark, size], ["go", now], ["got", now, "kept" | "away" | "stuck" | "none"]]}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const ANSWERS = ['kept', 'away', 'stuck', 'none'];
// outbox({first: 30000, longest: 300000, most: 500000}) -> b. How long to wait after the first time nobody answers, the longest it'll wait, and how much goes in one load
function outbox({ first = 30000, longest = 300000, most = 500000 } = {}) {
  const owed = new Map(); let state = 'kept', flying = null, wait = first, next = 0;
  const b = {
    // put(id, mark, size): this has changed. `mark` is anything that tells one copy of it from another. Keep the thing itself where you keep things, before you say so here       drop(id): it isn't wanted any more
    put(id, mark, size = 0) { owed.set(id, { mark, size }); if (state === 'kept') state = 'asking'; }, drop(id) { owed.delete(id); if (!owed.size && state !== 'none' && !flying) state = 'kept'; },
    // go(now) -> [id, ...] to send now, or none. It's then on its way until got() is told what came of it
    go(now) { if (flying || now < next || state === 'none') return []; const out = []; let size = 0; for (const [id, x] of owed) { if (out.length && size + x.size > most) break; out.push(id); size += x.size; } if (out.length) flying = out.map((id) => [id, owed.get(id).mark]); return out; },
    // got(now, answer): 'kept' they have it · 'away' nobody answered · 'stuck' they answered and couldn't · 'none' there's nobody there to keep anything, so stop asking
    got(now, answer) {
      if (!flying) return; const sent = flying; flying = null;
      if (answer === 'kept') { for (const [id, mark] of sent) if (owed.has(id) && owed.get(id).mark === mark) owed.delete(id); wait = first; next = now; state = owed.size ? 'asking' : 'kept'; return; }
      state = answer; if (answer === 'away') { next = now + wait; wait = Math.min(wait * 2, longest); } if (answer === 'stuck') next = now + longest;
    },
    // state() -> 'kept' everything's over there · 'asking' · 'away' · 'stuck' · 'none'       owes() -> [id, ...]: what's still only here, whatever the state       when() -> the soonest worth trying again, or null
    state: () => state, owes: () => [...owed.keys()], when: () => (flying || !owed.size || state === 'none' ? null : next),
  }; return b;
}
// at(case) -> {ok, says: [{sent, state, owes, when}]}, one for each thing done
function at(c) {
  const num = (x) => Number.isFinite(x) && x >= 0 && x <= 1e15, word = (x) => typeof x === 'string' && x.length > 0; if (!c || typeof c !== 'object' || !Array.isArray(c.does)) return no('case');
  if (![c.first, c.longest, c.most].every(num) || !(c.first > 0) || c.longest < c.first) return no('waits'); const b = outbox(c), says = [];
  const DO = { put: (id, mark, size) => word(id) && word(mark) && num(size) && (b.put(id, mark, size), []), drop: (id) => word(id) && (b.drop(id), []), go: (now) => num(now) && b.go(now), got: (now, a) => num(now) && ANSWERS.includes(a) && (b.got(now, a), []) };
  for (const d of c.does) { const sent = Array.isArray(d) && Object.hasOwn(DO, d[0]) && DO[d[0]](...d.slice(1)); if (!sent) return no('step'); says.push({ sent, state: b.state(), owes: b.owes(), when: b.when() }); } return { ok: true, says };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, outbox, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['goes-over-later'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
