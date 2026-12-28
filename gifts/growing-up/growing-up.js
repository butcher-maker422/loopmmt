#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// growing-up — how far along something is that's taking over its own jobs, one at a time, from whoever does them for it.
//
//   node growing-up.js at CASE.json   CASE {"jobs": [...], "stages": [{"id", "holds": {job: "self" | "shared" | whoever}, "ends": {"days": [least, most]} or {"sign": what, "waits": days}}, ...], "day": n, "signs": {stage id: day}, "roll": 0 to 1 or left out}
//
// EDGE: growing-up works from the stages you write down; it does NOT know how long a robin, a child or a new hire really takes.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'growing-up works from the stages you write down; it does NOT know how long a robin, a child or a new hire really takes.';
const HELP = 'growing-up' + ' ' + VERSION + ' — how far along something is that\'s taking over its own jobs, one at a time, from whoever does them for it.' + '\n\n  node growing-up.js at CASE.json\n\nCASE   ' + '{"jobs": [...], "stages": [{"id", "holds": {job: "self" | "shared" | whoever}, "ends": {"days": [least, most]} or {"sign": what, "waits": days}}, ...], "day": n, "signs": {stage id: day}, "roll": 0 to 1 or left out}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const num = (x) => typeof x === 'number' && Number.isFinite(x), thing = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), word = (x) => typeof x === 'string' && x !== '';
const lasts = (E, roll) => E.days[0] + (E.days[1] - E.days[0]) * roll;
// faults(jobs, stages) -> the first thing wrong with a list of stages, or null
function faults(jobs, stages) {
  if (!Array.isArray(jobs) || !jobs.length || !jobs.every(word)) return 'jobs'; if (!Array.isArray(stages) || !stages.length || !stages.every((s) => thing(s) && word(s.id) && thing(s.holds)) || new Set(stages.map((s) => s.id)).size !== stages.length) return 'stages';
  for (const [i, s] of stages.entries()) {
    if (!jobs.every((j) => Object.hasOwn(s.holds, j) && word(s.holds[j]))) return 'nobody-has-it';
    const E = s.ends, days = thing(E) && Array.isArray(E.days) && E.days.length === 2 && E.days.every(num) && E.days[0] >= 0 && E.days[1] >= E.days[0], sign = thing(E) && word(E.sign) && num(E.waits) && E.waits >= 0;
    if (i === stages.length - 1 ? E !== undefined : days === sign) return 'ends';                        // the last one doesn't end, and every other ends one way
    const was = stages[i - 1]; if (was && jobs.some((j) => was.holds[j] === 'self' && s.holds[j] !== 'self')) return 'handed-back';   // the one law: a job once taken over isn't given back
  }
  return null;
}
// where(stages, day, signs, roll) -> {stage, n, into: days into it, left: days till the next or null, state: 'growing' | 'waiting' | 'lost' | 'grown'}
//   signs {stage id: the day its sign came}     roll, 0 to 1: a quick one or a slow one; 0.5 if left out
function where(stages, day, signs = {}, roll = 0.5) {
  let d = day;
  for (let n = 0; ; n++) {
    const s = stages[n], E = s.ends, left = d; if (!E) return { stage: s, n, into: left, left: null, state: 'grown' };
    if (E.days) { const long = lasts(E, roll); if (left < long) return { stage: s, n, into: left, left: long - left, state: 'growing' }; d = left - long; continue; }
    const came = Object.hasOwn(signs, s.id) ? signs[s.id] : Infinity, on = day >= came ? day - came : null;                 // on: days since the sign
    if (on === null) { if (left > E.waits) return { stage: s, n, into: left, left: null, state: 'lost' }; return { stage: s, n, into: left, left: null, state: 'waiting' }; }
    if (left - on > E.waits) return { stage: s, n, into: left, left: null, state: 'lost' }; d = on;
  }
}
// own(jobs, stage) -> how many of the jobs are its own; a shared one is half
const own = (jobs, s) => jobs.reduce((n, j) => n + (s.holds[j] === 'self' ? 1 : s.holds[j] === 'shared' ? 0.5 : 0), 0);
// help(stages, who) -> how many days `who` has at least one of the jobs, from the first stage till the first where they've none; null when that's up to a sign
function help(stages, who) { let n = 0; for (const s of stages) { if (!Object.values(s.holds).includes(who)) break; if (!s.ends) return Infinity; if (s.ends.sign !== undefined) return null; n += lasts(s.ends, 0.5); } return n; }
// at(case) -> {ok, stage, n, into, left, state, own, of, others: {who: [the jobs they still do]}}
function at(c) {
  if (!thing(c)) return no('case'); const wrong = faults(c.jobs, c.stages); if (wrong) return no(wrong); if (!num(c.day) || c.day < 0) return no('day');
  if (c.signs !== undefined && !(thing(c.signs) && Object.values(c.signs).every((x) => num(x) && x >= 0))) return no('signs'); if (c.roll !== undefined && !(num(c.roll) && c.roll >= 0 && c.roll <= 1)) return no('roll');
  const w = where(c.stages, c.day, c.signs, c.roll), others = {}; for (const j of c.jobs) { const h = w.stage.holds[j]; if (h !== 'self') (others[h] = others[h] || []).push(j); }
  return { ok: true, stage: w.stage.id, n: w.n, into: w.into, left: w.left, state: w.state, own: own(c.jobs, w.stage), of: c.jobs.length, others };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, faults, where, own, help, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['growing-up'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
