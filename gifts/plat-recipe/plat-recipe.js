#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// plat-recipe — the Plat's lot recipe card: every field a world is made from, checked against a place pack, resolved.
//
// A Plat world is f(R, log): the recipe R and the lot's event log. This gift is R. It takes a recipe (any field left
// out takes the card's preset), a place pack (as place-pack loads it) and, only when the recipe starts "now", today's
// date; it checks each field against the pack and the card's bounds, and returns the recipe resolved: every field
// filled, the start a date, the seed word's number, the year's length. A rule the player tightens is the town's own
// number; a rule loosened past the pack is refused as a variance, which is the board's to decide.
//
//   node plat-recipe.js card CARD.json      CARD = {"pack": {...}, "recipe": {...}, "today"?: "YYYY-MM-DD"}
//   node plat-recipe.js season CARD.json DAY the season of lot-day DAY (0 is the first) under the resolved calendar
//   node plat-recipe.js seed WORD           the seed word's number
//   node plat-recipe.js --help
//
// plat-recipe checks and resolves a lot's recipe against a place pack; it does NOT draw the land, light the lot,
// keep time, judge a lot's zoning, decide a variance, or read the clock (a "now" start needs today's date given).
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.3';
const EDGE = 'plat-recipe checks and resolves a lot\'s recipe against a place pack; it does NOT draw the land, light the '
  + 'lot, keep time, judge a lot\'s zoning, decide a variance, or read the clock (a "now" start needs today\'s date given).';

const SEASONS = ['Spring', 'Summer', 'Fall', 'Winter'];
const RULES = { lot_area_sqft: 'min', frontage_ft: 'min', setback_ft: 'min', side_ft: 'min', rear_ft: 'min', height_ft: 'max',
  cover_pct: 'max' };   // place-pack v1.1's seven rules
const RECIPE_KEYS = ['calendar', 'district', 'latitude', 'light', 'relief', 'rules', 'seed', 'size', 'start', 'use'];
// the relief dial's four stops (v1.3, D10), a copy of projects/the-plat/relief-stops-v1.json's stops[].name in its order;
// conformance's U-relief row holds the two equal. The card keeps the stop's name; the grain is the stops file's.
const RELIEF = ['gentle', 'rolling', 'hilly', 'rugged'];
const USES = ['residential', 'nonresidential', 'recreation'];
// place-pack v1.1's fact vocabulary, copied (no gift imports another); conformance checks the two agree
const FACTS = { adjoins: ['coastal-or-free-river', 'other'], river: ['significant', 'other'], rp_allowed: ['yes', 'no'],
  shore: ['gpa', 'other'], structure: ['principal', 'accessory', 'water-dependent', 'no-floor-area', 'boat-launch',
    'school-municipal'], use: ['residential', 'nonresidential', 'recreation'], water: ['tidal', 'nontidal'] };
const DAY_MINUTES = 1440;                 // §6 Call 3 (ruled to the Conn): a fixed 24-hour day in v1
const ACRE = [316160658n, 78125n];        // m2 per acre, exact (the lattice's own constant)
const MIN_ACRES = [1n, 4n], MAX_ACRES = [100n, 1n];   // §3.2: a quarter acre to 100 acres

// The card's presets (§3.2): a modest lot, a rural residential district, Maine's four seasons, Maine light, today.
// Season lengths are the astronomical seasons at 45° N rounded to whole days (pencil, refined in play); the preset
// latitude is the middle of the Maine pack's band, never a real lot's.
const PRESET = {
  size: { area: '4', unit: 'acre' },
  district: 'cumberland-rr1',
  use: 'residential',
  calendar: [['Spring', 93], ['Summer', 93], ['Fall', 90], ['Winter', 89]],
  light: { preset: 'maine' },
  latitude: 4500,
  start: 'now',
  rules: {},
  seed: 'first light',
  relief: 'rolling',
};

function no(law, at) { return { ok: false, law, at: at || '' }; }
// ---- the caller's value, read without running its code: the house's caller-reader, stamped from its one source ----
/* >>> gift-block caller-reader · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* caller-reader: read a caller's JSON-shaped value without running the caller's code. Every value is read once, from
   its own property descriptor (a value behind a getter is no value); a record's own keys must be exactly the ones
   asked for, enumerable or not, and a symbol key is no key; keys come back in UTF-16 code-unit order; a list's length
   must be a safe whole number and the list is read index by index (a hole is no list). A Proxy is outside the promise:
   its traps are the caller's own code and reflection must call them, so whatever they answer is judged like any value,
   and a trap that throws (or a revoked Proxy) is no value, refused at its place by the caller, never thrown.
   Callers walk a map key by key: keys(o), then own(o, k) for each key after its key law holds, so an earlier broken
   law always wins over a later value. Joins: palette-binding (where it was first written, after that Gift's first
   outside read), style-check (whose first outside read hardened it), lattice-lookup. */
const isList = (v) => { try { return Array.isArray(v); } catch (e) { return null; } };   // a revoked Proxy throws: neither
const isObj = (v) => v !== null && typeof v === 'object' && isList(v) === false;
const ABSENT = Symbol('absent');
// A Proxy's traps are the caller's own code, and reflection must call them, so a Proxy is outside the promise that no
// caller code runs: whatever its traps answer is judged like any value, and a trap that throws (or a revoked Proxy)
// is no value, refused at its place, never thrown. For plain objects and arrays no caller code ever runs.
function own(o, k) {   // kills: reader-getter (the descriptor, never o[k])
  let d;
  try { d = Reflect.getOwnPropertyDescriptor(o, k); } catch (e) { return ABSENT; }
  return d !== undefined && 'value' in d ? d.value : ABSENT;
}
// the own string keys of o, enumerable or not, in UTF-16 code-unit order; null when o has a symbol key or cannot be read
function keys(o) {
  let k;
  try { k = Reflect.ownKeys(o); } catch (e) { return null; }   // kills: reader-own-keys (every own key, not Object.keys)
  if (k.some((x) => typeof x !== 'string')) return null;
  return k.slice().sort();
}
// a record: own keys exactly ks, each a plain value; else null
function record(o, ks) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null || k.length !== ks.length || !k.every((x, i) => x === ks[i])) return null;
  const out = {};
  for (const x of ks) { const v = own(o, x); if (v === ABSENT) return null; out[x] = v; }
  return out;
}
// a list of lo..hi entries, its length a safe whole number, read by index; a hole or a getter at an index is no list;
// other own keys are never read
function list(a, lo, hi) {
  if (!isList(a)) return null;
  const n = own(a, 'length');
  if (!Number.isSafeInteger(n) || n < lo || n > hi) return null;   // kills: reader-length (NaN passes both bounds)
  const out = [];
  for (let i = 0; i < n; i++) { const v = own(a, String(i)); if (v === ABSENT) return null; out.push(v); }
  return out;
}
/* <<< gift-block caller-reader <<< */
const isNat = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// compared key by key over every own string key: a joined string lets one key holding a comma pass as two (support-check
// read 1 f2's class), and a hidden or symbol key is a key (v1.2)
const keysIs = (o, ks) => { const k = keys(o); return k !== null && k.length === ks.length && k.every((x, i) => x === ks[i]); };

function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  if (y < 1600 || m < 1 || m > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

// an exact non-negative rational from "n" or "n/d" (no sign, no spaces, no leading zeros but "0")
function parseRat(s) {
  if (typeof s !== 'string') return null;
  const m = /^(0|[1-9]\d{0,17})(?:\/([1-9]\d{0,17}))?$/.exec(s);
  if (!m) return null;
  return [BigInt(m[1]), m[2] ? BigInt(m[2]) : 1n];
}
const le = (a, b) => a[0] * b[1] <= b[0] * a[1];

// ---- canonical JSON, read without running the caller's code: the house's plain-canonical, stamped ----
/* >>> gift-block plain-canonical · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* plain-canonical: canonical JSON of a plain value, read without running the caller's code. Needs the caller-reader
   block above it (isList, isObj, own, keys, ABSENT). Every value is read once from its own property descriptor; a
   record's keys are all its own string keys, enumerable or not, in UTF-16 code-unit order; a list is read index by
   index under a safe whole-number length. Anything that is not plain JSON — a value behind a getter, a symbol key, a
   hole, a number that is not finite, a function, a nesting past 256, a Proxy whose trap throws — makes the answer
   null, never a throw and never a guess. A gift's own answers are plain, so they always serialize. Joins: use-map and
   roof-plan (written after use-map's first outside read, finding 1: the exported serializer ran a caller's getter,
   map method and species). */
function canonical(v) { return plainCanon(v, 0); }
function plainCanon(v, depth) {
  if (depth > 256) return null;
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') return Number.isFinite(v) ? JSON.stringify(v) : null;
  if (isList(v) === true) {
    const n = own(v, 'length');
    if (!Number.isSafeInteger(n) || n < 0) return null;
    const parts = [];
    for (let i = 0; i < n; i++) {
      const x = own(v, String(i));
      const s = x === ABSENT ? null : plainCanon(x, depth + 1);
      if (s === null) return null;
      parts.push(s);
    }
    return '[' + parts.join(',') + ']';
  }
  if (isObj(v)) {
    const k = keys(v);
    if (k === null) return null;
    const parts = [];
    for (const key of k) {
      const x = own(v, key);
      const s = x === ABSENT ? null : plainCanon(x, depth + 1);
      if (s === null) return null;
      parts.push(JSON.stringify(key) + ':' + s);
    }
    return '{' + parts.join(',') + '}';
  }
  return null;
}
/* <<< gift-block plain-canonical <<< */

// The seed word: trimmed, inner spaces collapsed, lower-cased; 1-40 characters of [a-z0-9 '-]. Its number is the
// 32-bit FNV-1a hash of those ASCII bytes (offset basis 2166136261, prime 16777619): one line in any language.
function normalWord(w) {
  if (typeof w !== 'string') return null;
  const n = w.trim().replace(/ +/g, ' ').toLowerCase();
  return /^[a-z0-9' -]{1,40}$/.test(n) ? n : null;
}
function seedOf(word) {
  const n = normalWord(word);
  if (n === null) return null;
  let h = 2166136261;
  for (let i = 0; i < n.length; i++) { h ^= n.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

// The pack's number for one rule, for the lot's use and a principal structure (the card's rules are the district's
// numbers for its buildings): the other facts (water, shore, adjoins, river, rp_allowed) are unknown until the land is
// drawn and the thing placed, so every combination of them is tried, first matching row first, as place-pack reads a rule; the strictest
// number any of them gives is the floor (or ceiling) the player may not cross, so the player's number is no looser
// than the pack whatever the land turns out to be. A combination that sets no number ('unread', null) constrains
// nothing; a rule with no number for any combination leaves the player free.
// A rule's rows, read by index under a safe whole-number length and kept: a row is read once, by descriptor, the first
// time the floor reaches it, and judged then, as before (a row past every combination's match is never read); a row
// whose `when` cannot be read plainly, or whose `when` holds a getter, is malformed; a `value` behind a getter is no
// value (v1.2, caller-reader). null when the rows are not a list.
function rowsOf(L) {
  if (isList(L) !== true) return null;
  const n = own(L, 'length');
  if (!Number.isSafeInteger(n) || n < 0) return null;
  const seen = [];
  const readRow = (r) => {
    if (!isObj(r)) return null;
    const w = own(r, 'when');
    if (!isObj(w)) return null;
    const wk = keys(w);
    if (wk === null) return null;
    const when = [];
    for (const k of wk) { const v = own(w, k); if (v === ABSENT) return null; when.push([k, v]); }
    return { when, value: own(r, 'value') };
  };
  return { n, at(i) { while (seen.length <= i) seen.push(readRow(own(L, String(seen.length)))); return seen[i]; } };
}

function strictest(rows, use, cmp) {
  let best;
  const land = Object.keys(FACTS).filter((k) => k !== 'use' && k !== 'structure').sort();
  let combos = [{ use, structure: 'principal' }];
  for (const k of land) combos = combos.flatMap((c) => FACTS[k].map((v) => Object.assign({}, c, { [k]: v })));
  for (const c of combos) {
    let row = null;
    for (let i = 0; i < rows.n; i++) {
      const r = rows.at(i);
      if (r === null) return 'bad';
      if (r.when.every(([k, v]) => c[k] === v)) { row = r; break; }
    }
    if (row === null || row.value === ABSENT) return 'bad';  // a pack place-pack would not load
    const v = row.value;
    if (v === null || v === 'unread') continue;
    if (!isNat(v)) return 'bad';
    if (best === undefined || (cmp === 'min' ? v > best : v < best)) best = v;
  }
  return best === undefined ? 'free' : best;
}

// card(pack, recipe, today) -> {ok: true, recipe, seed, year} or {ok: false, law, at}
function card(pack, recipe, today) {
  // every value is read once, by descriptor, at its own law (caller-reader): a getter is no value and fails that law
  // with that law's word and field; the pack's districts and rows, the recipe's fields, the calendar and the rules are
  // kept as snapshots, so the answer is built from what was judged and never from the caller's objects (v1.2)
  if (!isObj(pack)) return no('pack-bad');
  const DS = own(pack, 'districts');
  const band = list(own(pack, 'latitude_band'), 2, 2);
  if (!isObj(DS) || band === null || !Number.isSafeInteger(band[0]) || !Number.isSafeInteger(band[1])) return no('pack-bad');
  const dk = keys(DS);
  if (dk === null) return no('pack-bad');
  // every rule of every district readable for every use, before any field is read (Outside Read plat-recipe/1 #2):
  // pack-bad is the first law, so a malformed rule the player never touches still refuses the card here
  const districts = new Map();
  for (const d of dk) {
    const D = own(DS, d);
    const RU = isObj(D) ? own(D, 'rules') : ABSENT;
    if (!isObj(D) || !isObj(RU)) return no('pack-bad', 'districts.' + d);
    const rules = {};
    for (const k of Object.keys(RULES)) {
      const rows = rowsOf(own(RU, k));
      if (rows === null) return no('pack-bad', 'districts.' + d + '.rules.' + k);
      for (const u of USES) if (strictest(rows, u, RULES[k]) === 'bad') return no('pack-bad', 'districts.' + d + '.rules.' + k);
      rules[k] = rows;
    }
    districts.set(d, rules);
  }
  if (recipe === undefined) recipe = {};
  if (!isObj(recipe)) return no('recipe-not-object');
  // the recipe is closed over every own key, a hidden or symbol one too; the first stray is named in the order written
  if (keys(recipe) === null) return no('recipe-keys');
  let order;
  try { order = Reflect.ownKeys(recipe); } catch (e) { return no('recipe-keys'); }
  for (const k of order) if (!RECIPE_KEYS.includes(k)) return no('recipe-keys', k);
  const R = {};
  for (const k of RECIPE_KEYS) R[k] = has(recipe, k) ? own(recipe, k) : PRESET[k];

  // size: an exact area, a quarter acre to 100 acres
  const s = R.size;
  const unit = isObj(s) ? own(s, 'unit') : ABSENT;
  if (!isObj(s) || !keysIs(s, ['area', 'unit']) || (unit !== 'acre' && unit !== 'm2')) return no('size-bad', 'size');
  const area = own(s, 'area');
  const a = parseRat(area);
  if (!a || a[0] === 0n) return no('size-bad', 'size.area');
  const m2 = unit === 'acre' ? [a[0] * ACRE[0], a[1] * ACRE[1]] : a;
  const lo = [MIN_ACRES[0] * ACRE[0], MIN_ACRES[1] * ACRE[1]], hi = [MAX_ACRES[0] * ACRE[0], MAX_ACRES[1] * ACRE[1]];
  if (!le(lo, m2) || !le(m2, hi)) return no('size-out-of-range', 'size');

  // the district, from the active pack
  if (typeof R.district !== 'string' || !districts.has(R.district)) return no('district-unknown', 'district');
  const D = districts.get(R.district);
  if (!USES.includes(R.use)) return no('use-bad', 'use');

  // the calendar: a cyclic word of seasons, each with a length in lot-days
  const CL = R.calendar;
  const cn = isList(CL) === true ? own(CL, 'length') : ABSENT;
  if (!Number.isSafeInteger(cn) || cn < 1 || cn > 12) return no('calendar-bad', 'calendar');
  const cal = [];
  let year = 0;
  for (let i = 0; i < cn; i++) {
    const L = list(own(CL, String(i)), 2, 2);
    if (L === null || !SEASONS.includes(L[0]) || !isNat(L[1]) || L[1] < 1 || L[1] > 1000) {
      return no('calendar-bad', 'calendar[' + i + ']');
    }
    cal.push(L);
    year += L[1];
  }

  // the light: a preset, or day and night minutes that make the fixed day
  const li = R.light;
  if (!isObj(li)) return no('light-bad', 'light');
  const lk = keys(li);
  let light;
  if (lk === null) return no('light-bad', 'light');
  if (has(li, 'preset')) {
    const preset = own(li, 'preset');
    if (lk.length !== 1 || (preset !== 'maine' && preset !== '12/12')) return no('light-bad', 'light');
    light = { preset };
  } else {
    const day = own(li, 'day'), night = own(li, 'night');
    if (!keysIs(li, ['day', 'night']) || !isNat(day) || !isNat(night) || day + night !== DAY_MINUTES) return no('light-bad', 'light');
    light = { day, night };
  }

  // the latitude: inside the pack's band (the sun-table refuses outside it)
  if (!Number.isSafeInteger(R.latitude)) return no('latitude-bad', 'latitude');
  if (R.latitude < band[0] || R.latitude > band[1]) return no('latitude-outside-band', 'latitude');

  // the clock's start: a date, or "now" resolved from the date the caller gives
  let start = R.start;
  if (start === 'now') {
    if (today === undefined) return no('start-needs-today', 'start');
    if (!isDate(today)) return no('today-bad', 'today');
    start = today;
  } else if (!isDate(start)) return no('start-bad', 'start');

  // the subdivision rules: the player may tighten a rule, never loosen it past the pack (that is a variance)
  const RR = R.rules;
  const rk = isObj(RR) ? keys(RR) : null;
  if (rk === null) return no('rules-bad', 'rules');
  // every rule's name and number first, then the comparisons (Outside Read plat-recipe/1 #1: rules-bad precedes
  // variance-needed for the whole rules object, not rule by rule)
  const rules = {};
  for (const k of rk) {
    const v = own(RR, k);
    if (!has(RULES, k) || !isNat(v)) return no('rules-bad', 'rules.' + k);
    if (k === 'cover_pct' && v > 100) return no('rules-bad', 'rules.' + k);
    rules[k] = v;
  }
  for (const k of rk) {
    const w = strictest(D[k], R.use, RULES[k]);
    if (w !== 'free' && (RULES[k] === 'min' ? rules[k] < w : rules[k] > w)) return no('variance-needed', 'rules.' + k);
  }

  // the seed word
  const seed = seedOf(R.seed);
  if (seed === null) return no('seed-bad', 'seed');

  // the relief (v1.3, D10): a stop's name, checked last so every earlier refusal is unchanged
  if (typeof R.relief !== 'string' || !RELIEF.includes(R.relief)) return no('relief-bad', 'relief');

  const out = { calendar: cal.map((L) => [L[0], L[1]]), district: R.district, latitude: R.latitude, light, relief: R.relief, rules,
    seed: normalWord(R.seed), size: { area, unit }, start, use: R.use };
  return { ok: true, recipe: out, seed, year };
}

// season(calendar, day) -> the season of lot-day `day` (0 is the first): the day modulo the word's length (§3.2)
function season(calendar, day) {
  // the calendar read by index and by descriptor, never through the caller's iterator (v1.2); a season that cannot be
  // read plainly answers null
  if (isList(calendar) !== true || !isNat(day)) return null;
  const n = own(calendar, 'length');
  if (!Number.isSafeInteger(n) || n < 0) return null;
  const C = [];
  for (let i = 0; i < n; i++) { const L = list(own(calendar, String(i)), 2, 2); if (L === null) return null; C.push(L); }
  let year = 0;
  for (const L of C) year += L[1];
  let d = day % year;
  for (const L of C) { if (d < L[1]) return L[0]; d -= L[1]; }
  return null;
}

const api = { card, season, seedOf, normalWord, canonical, isDate, PRESET, SEASONS, RELIEF, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['plat-recipe'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'plat-recipe ' + VERSION,
    '  node plat-recipe.js card CARD.json        CARD {"pack", "recipe", "today"?}: the recipe resolved, or the first law',
    '  node plat-recipe.js season CARD.json DAY  the season of lot-day DAY (0 is the first) under the resolved calendar',
    '  node plat-recipe.js seed WORD             the seed word\'s number (FNV-1a 32 of the normalised word)',
    '  recipe keys: ' + RECIPE_KEYS.join(', ') + ' (any left out takes the preset)',
    '  exit 0 ok · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (!cmd || cmd === '--help' || cmd === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = cmd ? 0 : 2; return; }
  const refuse = (r) => { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; };
  if (cmd === 'seed' && argv[1] !== undefined) {
    const n = seedOf(argv[1]);
    if (n === null) return refuse(no('seed-bad', 'seed'));
    process.stdout.write(n + '\n'); process.exitCode = 0; return;
  }
  if ((cmd !== 'card' && cmd !== 'season') || !argv[1] || (cmd === 'season' && !/^\d{1,15}$/.test(argv[2] || ''))) {
    process.stderr.write(HELP + '\n'); process.exitCode = 2; return;
  }
  let c;
  try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { return refuse(no('card-unreadable')); }
  if (!isObj(c) || !has(c, 'pack')) return refuse(no('card-bad'));
  const r = card(c.pack, c.recipe, c.today);
  if (!r.ok) return refuse(r);
  if (cmd === 'season') { process.stdout.write(season(r.recipe.calendar, Number(argv[2])) + '\n'); process.exitCode = 0; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
