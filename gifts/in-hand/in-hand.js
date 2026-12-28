#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// in-hand — whether a press was a click or the start of a carry, and what the hand does with a thing from then on.
//
//   node in-hand.js at CASE.json   CASE {"events": [{"type": "down", "id": 1, "x": 0, "y": 0, "thing": "chair"}, ...], "slop": 6 or left out, "square": 32 or left out, "give": 0.15 or left out}
//
// EDGE: in-hand knows where the hand is; it does NOT draw the thing, and it never decides whether it may be set down there.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'in-hand knows where the hand is; it does NOT draw the thing, and it never decides whether it may be set down there.';
const HELP = 'in-hand' + ' ' + VERSION + ' — whether a press was a click or the start of a carry, and what the hand does with a thing from then on.' + '\n\n  node in-hand.js at CASE.json\n\nCASE   ' + '{"events": [{"type": "down", "id": 1, "x": 0, "y": 0, "thing": "chair"}, ...], "slop": 6 or left out, "square": 32 or left out, "give": 0.15 or left out}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const SLOP = 6, MOST = 100000, num = (x) => typeof x === 'number' && Number.isFinite(x);
// step(state, event, slop) -> {state, did}. state is null with nothing in the hand; `did` is 'lift', 'move', 'turn', 'drop', 'tap', 'home' or null. Nothing handed in is written to
//   {type: 'down', id, x, y, thing}   {type: 'move', id, x, y}   {type: 'turn', by} quarter turns   {type: 'up', id, x, y}   {type: 'off'} the pointer was lost, or they thought better of it
function step(s, e, slop = SLOP) {
  const same = () => ({ state: s, did: null });
  if (e.type === 'down') return s ? same() : { state: { id: e.id, thing: e.thing, from: [e.x, e.y], at: [e.x, e.y], up: false, turned: 0 }, did: null };
  if (!s) return same();
  if (e.type === 'turn') return s.up && e.by ? { state: Object.assign({}, s, { turned: (((s.turned + e.by) % 4) + 4) % 4 }), did: 'turn' } : same();
  if (e.type === 'off') return { state: null, did: s.up ? 'home' : null };
  if (e.id !== s.id) return same();
  if (e.type === 'move') { const up = s.up || Math.hypot(e.x - s.from[0], e.y - s.from[1]) >= slop; return { state: Object.assign({}, s, { at: [e.x, e.y], up }), did: up ? (s.up ? 'move' : 'lift') : null }; }
  if (e.type === 'up') return { state: null, did: s.up ? 'drop' : 'tap' };
  return same();
}
// settle(was, want, give) -> the whole square `want` falls in, but `was` for as long as the hand is within `give` of a square of its edge. was: null the first time
const settle = (was, want, give) => (was !== null && Math.abs(want - was) <= 0.5 + give ? was : Math.round(want));
const TYPES = ['down', 'move', 'turn', 'up', 'off'];
const wrong = (e) => e === null || typeof e !== 'object' || !TYPES.includes(e.type) || (e.type === 'turn' ? !Number.isInteger(e.by) : e.type !== 'off' && !(num(e.id) && num(e.x) && num(e.y)));
// at(case) -> {ok, did: [each event's], over: [[column, row] or null, each event's], state}
function at(c) {
  if (c === null || typeof c !== 'object' || !Array.isArray(c.events)) return no('case'); if (c.events.length > MOST) return no('too-many'); if (c.events.some(wrong)) return no('event');
  const slop = c.slop === undefined ? SLOP : c.slop, square = c.square === undefined ? 1 : c.square, give = c.give === undefined ? 0.15 : c.give; if (!num(slop) || slop < 0 || !num(square) || square <= 0 || !num(give) || give < 0) return no('feel');
  let state = null, on = null; const did = [], over = [];
  for (const e of c.events) { const got = step(state, e, slop); state = got.state; did.push(got.did); if (!state || !state.up) on = null; else on = state.at.map((v, i) => settle(on && on[i], v / square, give)); over.push(on); }
  return { ok: true, did, over, state };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, step, settle, at, SLOP };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['in-hand'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
