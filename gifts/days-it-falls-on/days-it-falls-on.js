#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// days-it-falls-on — every day a repeating event falls on, and the exact moment each one starts, right through the clocks changing.
//
//   node days-it-falls-on.js at CASE.json   CASE {"starts": "2026-01-13T09:00", "rule": "FREQ=MONTHLY;BYDAY=2TU", "zone": "America/New_York" or left out, "most": 1 to 1000}
//
// EDGE: days-it-falls-on reads repeats by the day, week, month and year; it does NOT do ones by the hour, by the week of the year or by the day of the year, and it says so instead of guessing.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'days-it-falls-on reads repeats by the day, week, month and year; it does NOT do ones by the hour, by the week of the year or by the day of the year, and it says so instead of guessing.';
const HELP = 'days-it-falls-on' + ' ' + VERSION + ' — every day a repeating event falls on, and the exact moment each one starts, right through the clocks changing.' + '\n\n  node days-it-falls-on.js at CASE.json\n\nCASE   ' + '{"starts": "2026-01-13T09:00", "rule": "FREQ=MONTHLY;BYDAY=2TU", "zone": "America/New_York" or left out, "most": 1 to 1000}' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], DAY = 86400000, MOST = 1000, pad = (n, w = 2) => String(n).padStart(w, '0');
// a day is a day number, 0 for 1 January 1970, which was a Thursday
const dayNo = (y, mo, d) => Math.round(Date.UTC(y, mo - 1, d) / DAY), ofDay = (n) => { const t = new Date(n * DAY); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; }, dow = (n) => (((n + 4) % 7) + 7) % 7, monthLen = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
// clockOf('2026-01-13T09:00' or '20260113T090000Z') -> {y, mo, d, h, mi, s, day: no time was given, utc}, or null for a day there isn't
function clockOf(text) {
  const m = /^(\d{4})-?(\d\d)-?(\d\d)(?:T(\d\d):?(\d\d)(?::?(\d\d))?(Z)?)?$/.exec(String(text)); if (!m) return null; const [y, mo, d, h, mi, s] = m.slice(1, 7).map((x) => +(x || 0));
  return mo < 1 || mo > 12 || d < 1 || d > monthLen(y, mo) || h > 23 || mi > 59 || s > 59 || y < 1000 ? null : { y, mo, d, h, mi, s, day: m[4] === undefined, utc: !!m[7] };
}
// ruleOf('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH') -> the rule, or null when there's a word in it this doesn't do
function ruleOf(text) {
  const p = new Map(); for (const part of String(text).replace(/^RRULE:/i, '').split(';').filter(Boolean)) { const m = /^\s*([A-Za-z]+)\s*=\s*([^=]+?)\s*$/.exec(part); if (!m || p.has(m[1].toUpperCase())) return null; p.set(m[1].toUpperCase(), m[2].toUpperCase()); }
  const r = { freq: p.get('FREQ'), interval: 1, count: 0, until: null, byDay: [], byMonthDay: [], byMonth: [], setPos: [], wkst: 1 }; if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.freq)) return null;
  const nums = (v, most, under) => { const a = v.split(',').map((x) => (/^[+-]?\d+$/.test(x) ? +x : NaN)); return a.every((n) => n && Math.abs(n) <= most && (under || n > 0)) ? a : null; };
  for (const [k, v] of p) {
    if (k === 'FREQ') continue; const one = /^\d+$/.test(v) && +v > 0 ? +v : 0;
    if (k === 'INTERVAL') { if (!one || one > 9999) return null; r.interval = one; } else if (k === 'COUNT') { if (!one) return null; r.count = one; } else if (k === 'UNTIL') { r.until = clockOf(v); if (!r.until) return null; }
    else if (k === 'BYDAY') { for (const x of v.split(',')) { const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x); if (!m || m[1] === '0' || (m[1] && !['MONTHLY', 'YEARLY'].includes(r.freq))) return null; r.byDay.push({ n: m[1] ? +m[1] : 0, day: DAYS.indexOf(m[2]) }); } }
    else if (k === 'BYMONTHDAY') { r.byMonthDay = nums(v, 31, true); if (!r.byMonthDay || r.freq === 'WEEKLY') return null; } else if (k === 'BYMONTH') { r.byMonth = nums(v, 12, false); if (!r.byMonth) return null; } else if (k === 'BYSETPOS') { r.setPos = nums(v, 366, true); if (!r.setPos) return null; }
    else if (k === 'WKST') { r.wkst = DAYS.indexOf(v); if (r.wkst < 0) return null; } else return null;
  }
  return (r.count && r.until) || (r.setPos.length && !r.byDay.length && !r.byMonthDay.length && !r.byMonth.length) ? null : r;
}
// weekdays(from, upto, byDay) -> the days in a span a list like 2TU,-1FR names; 2TU counts from the start of the span and -1FR from its end
function weekdays(from, upto, byDay) {
  const out = new Set(); for (const { n, day } of byDay) { const all = []; for (let d = from + ((day - dow(from) + 7) % 7); d <= upto; d += 7) all.push(d); if (!n) all.forEach((d) => out.add(d)); else { const hit = n > 0 ? all[n - 1] : all[all.length + n]; if (hit !== undefined) out.add(hit); } } return [...out];
}
function inMonth(y, mo, r, startDay) {
  const first = dayNo(y, mo, 1), len = monthLen(y, mo), md = r.byMonthDay.map((n) => (n > 0 ? n : len + 1 + n)).filter((n) => n >= 1 && n <= len).map((n) => first + n - 1);
  if (r.byMonthDay.length && r.byDay.length) { const w = new Set(weekdays(first, first + len - 1, r.byDay.map((b) => ({ n: 0, day: b.day })))); return md.filter((d) => w.has(d)); }
  if (r.byMonthDay.length) return md; if (r.byDay.length) return weekdays(first, first + len - 1, r.byDay); return startDay <= len ? [first + startDay - 1] : [];
}
// daysOf(start {y, mo, d}, rule, most, last) -> day numbers, the first one always first, no more than `most` of them and none past `last`
function daysOf(start, r, most, last = Infinity) {
  const s0 = dayNo(start.y, start.mo, start.d), out = [s0];
  for (let k = 0, empty = 0; empty < 500 && out.length < most; k++) {
    let set = [], edge;
    if (r.freq === 'DAILY') { edge = s0 + k * r.interval; const [y, mo, d] = ofDay(edge); if ((!r.byDay.length || r.byDay.some((b) => b.day === dow(edge))) && (!r.byMonthDay.length || r.byMonthDay.some((n) => (n > 0 ? n : monthLen(y, mo) + 1 + n) === d))) set = [edge]; }
    else if (r.freq === 'WEEKLY') { edge = s0 - ((dow(s0) - r.wkst + 7) % 7) + k * 7 * r.interval; set = (r.byDay.length ? r.byDay.map((b) => b.day) : [dow(s0)]).map((day) => edge + ((day - r.wkst + 7) % 7)); }
    else if (r.freq === 'MONTHLY') { const m = start.y * 12 + start.mo - 1 + k * r.interval, y = Math.floor(m / 12), mo = (m % 12) + 1; if (y > 9999) return out; edge = dayNo(y, mo, 1); set = !r.byMonth.length || r.byMonth.includes(mo) ? inMonth(y, mo, r, start.d) : []; }
    else { const y = start.y + k * r.interval; if (y > 9999) return out; edge = dayNo(y, 1, 1); if (r.byDay.length && !r.byMonth.length && !r.byMonthDay.length) set = weekdays(edge, dayNo(y, 12, 31), r.byDay); else for (const mo of r.byMonth.length ? r.byMonth : r.byMonthDay.length ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [start.mo]) set = set.concat(inMonth(y, mo, r, start.d)); }
    if (r.byMonth.length) set = set.filter((d) => r.byMonth.includes(ofDay(d)[1])); set = [...new Set(set)].sort((a, b) => a - b);
    if (r.setPos.length) set = [...new Set(r.setPos.map((n) => (n > 0 ? set[n - 1] : set[set.length + n])).filter((d) => d !== undefined))].sort((a, b) => a - b);
    for (const d of set) { if (d <= s0) continue; if (d > last) return out; if ((r.count && out.length >= r.count) || out.length >= most) return out; out.push(d); }
    if (edge > last) return out; empty = set.length ? 0 : empty + 1;
  }
  return out;
}
const zones = new Map();
function zoneClock(zone) { if (!zones.has(zone)) { let f = null; try { f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }); } catch (e) { f = null; } zones.set(zone, f); } return zones.get(zone); }
// moment(w, zone) -> the true moment a clock on the wall there says that, in milliseconds. A time that comes twice in the fall is the first of the two; one the clocks skip in the spring is as long after midnight as it would have been, so 2:30 is 3:30
function moment(w, zone) {
  const w0 = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s); if (!zone) return w0;
  const lead = (t) => { const p = {}; for (const x of zoneClock(zone).formatToParts(new Date(t))) p[x.type] = +x.value; return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t; };
  const before = lead(w0 - DAY), after = lead(w0 + DAY); return lead(w0 - before) === before ? w0 - before : lead(w0 - after) === after ? w0 - after : w0 - before;
}
// at(case) -> {ok, days: ['2026-01-13T09:00:00', ...], moments: ['2026-01-13T14:00:00Z', ...], more: is there another after these}
function at(c) {
  if (c === null || typeof c !== 'object') return no('case'); const w = typeof c.starts === 'string' ? clockOf(c.starts) : null; if (!w || w.utc) return no('starts'); if (!Number.isInteger(c.most) || c.most < 1 || c.most > MOST) return no('most');
  if (c.zone !== undefined && (typeof c.zone !== 'string' || !zoneClock(c.zone))) return no('zone'); const r = typeof c.rule === 'string' ? ruleOf(c.rule) : null; if (!r) return no('rule');
  const u = r.until, wall = (d) => { const [y, mo, dd] = ofDay(d); return { ...w, y, mo, d: dd }; }, late = (d) => !!u && (u.day ? d > dayNo(u.y, u.mo, u.d) : moment(wall(d), c.zone) > moment(u, u.utc ? undefined : c.zone));
  const all = daysOf(w, r, c.most + 1, u ? dayNo(u.y, u.mo, u.d) + 1 : Infinity).filter((d, i) => !i || !late(d)), some = all.slice(0, c.most).map(wall), iso = (x) => pad(x.y, 4) + '-' + pad(x.mo) + '-' + pad(x.d) + (w.day ? '' : 'T' + pad(x.h) + ':' + pad(x.mi) + ':' + pad(x.s));
  return { ok: true, days: some.map(iso), moments: some.map((x) => new Date(moment(x, c.zone)).toISOString().replace('.000Z', 'Z')), more: all.length > c.most };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, ruleOf, daysOf, moment, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['days-it-falls-on'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
