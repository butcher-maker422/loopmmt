#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// palette-binding — a building's paint: each of its five surface roles bound to a colour from a palette, every colour
// carrying its address and its honest ISCC-NBS name set underneath whatever the player calls it.
//
// The Plat's plan (§3.5): "A palette per building from The Palette over the style's surface roles (wall, trim, roof,
// door, base); each colour is a Color with its honest ISCC-NBS name underneath whatever the player calls it.
// Repainting changes nothing in the lattice." The honest name is computed once by a colour tool and carried in the
// palette; this gift checks the palette and the binding, and its conformance re-derives every address and name set
// with that tool.
//
// A palette: {"v": 1, "colors": [{"id", "hex": "#rrggbb", "address": "ok1:L/a/b", "names": [...], "bound"}]}, ids in
// order; names are blocks of NBS Circular 553 (1955), a set because a colour on a block boundary takes every block that
// touches it; bound is how the name was read ("measured" or "explicit"; never "unmeasured").
// A binding: {"v": 1, "roles": {"wall", "trim", "roof", "door", "base": colour id}, "called": {colour id: the player's
// own name}} ("called" may be empty).
//
//   node palette-binding.js paint PALETTE.json BINDING.json    the building's paint, role by role
//   node palette-binding.js --help
//
// palette-binding says which colour each surface of a building wears and what that colour honestly is; it does NOT
// compute a colour's name or address (The Color does, once), choose a palette, draw anything, or touch the lattice.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.3';
const EDGE = 'palette-binding says which colour each surface of a building wears and what that colour honestly is; it '
  + 'does NOT compute a colour\'s name or address (The Color does, once), choose a palette, draw anything, or touch the '
  + 'lattice.';
const ROLES = Object.freeze(['base', 'door', 'roof', 'trim', 'wall']);   // frozen: no caller changes a later call's policy
const BOUNDS = Object.freeze(['explicit', 'measured']);
const COLORS_MAX = 64;
const NAMES_MAX = 267;    // a near-neutral colour honestly reads many blocks (the disc around white spans every hue)
const CALLED_MAX = 40;
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const HEX = /^#[0-9a-f]{6}$/;
const ADDRESS = /^ok1:-?[0-9]\.[0-9]{3}\/-?[0-9]\.[0-9]{3}\/-?[0-9]\.[0-9]{3}$/;
const CALLED = /^[^\u0000-\u001f\u007f-\u009f]{1,40}$/u;   // no C0, DEL or C1 control
const C_KEYS = Object.freeze(['address', 'bound', 'hex', 'id', 'names']);

// The 267 ISCC-NBS colour names of NBS Circular 553 (1955), block 1 to 267 — injected from the colour tool's own table;
// conformance holds this list equal to it, name for name.
const ISCC_NBS = Object.freeze([
  "vivid pink", "strong pink", "deep pink", "light pink", "moderate pink", "dark pink", "pale pink", "grayish pink",
  "pinkish white", "pinkish gray", "vivid red", "strong red", "deep red", "very deep red", "moderate red",
  "dark red", "very dark red", "light grayish red", "grayish red", "dark grayish red", "blackish red",
  "reddish gray", "dark reddish gray", "reddish black", "vivid yellowish pink", "strong yellowish pink",
  "deep yellowish pink", "light yellowish pink", "moderate yellowish pink", "dark yellowish pink",
  "pale yellowish pink", "grayish yellowish pink", "brownish pink", "vivid reddish orange", "strong reddish orange",
  "deep reddish orange", "moderate reddish orange", "dark reddish orange", "grayish reddish orange",
  "strong reddish brown", "deep reddish brown", "light reddish brown", "moderate reddish brown",
  "dark reddish brown", "light grayish reddish brown", "grayish reddish brown", "dark grayish reddish brown",
  "vivid orange", "brilliant orange", "strong orange", "deep orange", "light orange", "moderate orange",
  "brownish orange", "strong brown", "deep brown", "light brown", "moderate brown", "dark brown",
  "light grayish brown", "grayish brown", "dark grayish brown", "light brownish gray", "brownish gray",
  "brownish black", "vivid orange yellow", "brilliant orange yellow", "strong orange yellow", "deep orange yellow",
  "light orange yellow", "moderate orange yellow", "dark orange yellow", "pale orange yellow",
  "strong yellowish brown", "deep yellowish brown", "light yellowish brown", "moderate yellowish brown",
  "dark yellowish brown", "light grayish yellowish brown", "grayish yellowish brown", "dark grayish yellowish brown",
  "vivid yellow", "brilliant yellow", "strong yellow", "deep yellow", "light yellow", "moderate yellow",
  "dark yellow", "pale yellow", "grayish yellow", "dark grayish yellow", "yellowish white", "yellowish gray",
  "light olive brown", "moderate olive brown", "dark olive brown", "vivid greenish yellow",
  "brilliant greenish yellow", "strong greenish yellow", "deep greenish yellow", "light greenish yellow",
  "moderate greenish yellow", "dark greenish yellow", "pale greenish yellow", "grayish greenish yellow",
  "light olive", "moderate olive", "dark olive", "light grayish olive", "grayish olive", "dark grayish olive",
  "light olive gray", "olive gray", "olive black", "vivid yellow green", "brilliant yellow green",
  "strong yellow green", "deep yellow green", "light yellow green", "moderate yellow green", "pale yellow green",
  "grayish yellow green", "strong olive green", "deep olive green", "moderate olive green", "dark olive green",
  "grayish olive green", "dark grayish olive green", "vivid yellowish green", "brilliant yellowish green",
  "strong yellowish green", "deep yellowish green", "very deep yellowish green", "very light yellowish green",
  "light yellowish green", "moderate yellowish green", "dark yellowish green", "very dark yellowish green",
  "vivid green", "brilliant green", "strong green", "deep green", "very light green", "light green",
  "moderate green", "dark green", "very dark green", "very pale green", "pale green", "grayish green",
  "dark grayish green", "blackish green", "greenish white", "light greenish gray", "greenish gray",
  "dark greenish gray", "greenish black", "vivid bluish green", "brilliant bluish green", "strong bluish green",
  "deep bluish green", "very light bluish green", "light bluish green", "moderate bluish green", "dark bluish green",
  "very dark bluish green", "vivid greenish blue", "brilliant greenish blue", "strong greenish blue",
  "deep greenish blue", "very light greenish blue", "light greenish blue", "moderate greenish blue",
  "dark greenish blue", "very dark greenish blue", "vivid blue", "brilliant blue", "strong blue", "deep blue",
  "very light blue", "light blue", "moderate blue", "dark blue", "very pale blue", "pale blue", "grayish blue",
  "dark grayish blue", "blackish blue", "bluish white", "light bluish gray", "bluish gray", "dark bluish gray",
  "bluish black", "vivid purplish blue", "brilliant purplish blue", "strong purplish blue", "deep purplish blue",
  "very light purplish blue", "light purplish blue", "moderate purplish blue", "dark purplish blue",
  "very pale purplish blue", "pale purplish blue", "grayish purplish blue", "vivid violet", "brilliant violet",
  "strong violet", "deep violet", "very light violet", "light violet", "moderate violet", "dark violet",
  "very pale violet", "pale violet", "grayish violet", "vivid purple", "brilliant purple", "strong purple",
  "deep purple", "very deep purple", "very light purple", "light purple", "moderate purple", "dark purple",
  "very dark purple", "very pale purple", "pale purple", "grayish purple", "dark grayish purple", "blackish purple",
  "purplish white", "light purplish gray", "purplish gray", "dark purplish gray", "purplish black",
  "vivid reddish purple", "strong reddish purple", "deep reddish purple", "very deep reddish purple",
  "light reddish purple", "moderate reddish purple", "dark reddish purple", "very dark reddish purple",
  "pale reddish purple", "grayish reddish purple", "brilliant purplish pink", "strong purplish pink",
  "deep purplish pink", "light purplish pink", "moderate purplish pink", "dark purplish pink", "pale purplish pink",
  "grayish purplish pink", "vivid purplish red", "strong purplish red", "deep purplish red",
  "very deep purplish red", "moderate purplish red", "dark purplish red", "very dark purplish red",
  "light grayish purplish red", "grayish purplish red", "white", "light gray", "medium gray", "dark gray", "black"
]);
const KNOWN = new Set(ISCC_NBS);

function no(reason, at) { return { ok: false, reason, at: at === undefined ? null : at }; }
const str = (s, re) => typeof s === 'string' && re.test(s);

// ---- reading the caller's values -------------------------------------------------------------------------------
// Every value is read ONCE, from its own property descriptor: no getter, method, iterator or species of the caller's
// ever runs, and nothing after judgment reads the caller's objects again. A value behind a getter is no value.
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

// ---- the palette -----------------------------------------------------------------------------------------------
function readPalette(P) {
  const R = record(P, ['colors', 'v']);
  if (R === null) return no('palette-bad');
  if (R.v !== 1) return no('palette-version');
  const C = list(R.colors, 1, COLORS_MAX);
  if (C === null) return no('colors-bad');
  const byId = new Map();
  let prev = null;
  for (let i = 0; i < C.length; i++) {
    const c = record(C[i], C_KEYS);
    if (c === null) return no('color-bad', i);
    if (!str(c.id, ID) || !str(c.hex, HEX) || !str(c.address, ADDRESS)) return no('color-bad', i);
    if (typeof c.bound !== 'string' || !BOUNDS.includes(c.bound)) return no('color-bad', i);
    const N = list(c.names, 1, NAMES_MAX);
    if (N === null) return no('color-bad', i);
    const seen = new Set();
    for (const nm of N) {
      if (typeof nm !== 'string' || !KNOWN.has(nm) || seen.has(nm)) return no('color-bad', i);
      seen.add(nm);
    }
    if (prev !== null && !(prev < c.id)) return no('colors-not-canonical', i);
    prev = c.id;
    byId.set(c.id, Object.freeze({ id: c.id, hex: c.hex, address: c.address, names: Object.freeze(N), bound: c.bound }));   // kills: PB20
  }
  return { ok: true, byId };
}

// ---- the binding -----------------------------------------------------------------------------------------------
function readBinding(B, byId) {
  const R = record(B, ['called', 'roles', 'v']);
  if (R === null) return no('binding-bad');
  if (R.v !== 1) return no('binding-version');
  const roles = record(R.roles, ROLES);
  if (roles === null) return no('roles-bad');
  for (const r of ROLES) if (typeof roles[r] !== 'string' || !byId.has(roles[r])) return no('role-unbound', r);
  if (!isObj(R.called)) return no('called-bad');
  // key by key, in UTF-16 order: each key judged before the next is read (style-check read 1 f3)
  const ck = keys(R.called);
  if (ck === null) return no('called-bad');
  const called = new Map();
  for (const k of ck) {
    if (!byId.has(k)) return no('called-bad', k);
    const v = own(R.called, k);   // kills: PB25 (read after its key is judged, not snapshotted first)
    if (!str(v, CALLED)) return no('called-bad', k);
    called.set(k, v);
  }
  return { ok: true, roles, called };
}

function paint(P, B) {
  const p = readPalette(P);
  if (!p.ok) return p;
  const b = readBinding(B, p.byId);
  if (!b.ok) return b;
  const out = {};
  for (const r of ROLES) {   // only the judged snapshots from here: kills PB23
    const c = p.byId.get(b.roles[r]);
    out[r] = { id: c.id, hex: c.hex, address: c.address, names: c.names.slice(), honest: c.names.join(' or '),
      called: b.called.has(c.id) ? b.called.get(c.id) : null };
  }
  return { ok: true, paint: out };
}

// ---- the answer's canonical form: the house's plain-canonical, stamped from its one source ------------------------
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

const api = { paint, readPalette, canonical, ROLES, ISCC_NBS, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['palette-binding'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'palette-binding ' + VERSION,
    '  node palette-binding.js paint PALETTE.json BINDING.json   each surface role\'s colour, address, honest name and the player\'s name',
    '  exit 0 painted (stdout) · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  if (argv[0] !== 'paint' || argv.length !== 3) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const fs = require('fs');
  const load = (f) => { try { return { ok: true, doc: JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch (e) { return no('unreadable', f); } };
  // the palette is read and judged before the binding is opened, so its first broken law wins as in the API
  const a = load(argv[1]);
  let r = a.ok ? readPalette(a.doc) : a;
  if (r.ok) { const b = load(argv[2]); r = b.ok ? paint(a.doc, b.doc) : b; }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
