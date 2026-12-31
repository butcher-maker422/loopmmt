#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// style-check — does a style pack load? A pack is its tiles, its palette and its five surface roles; it loads only when
// every law of all three holds, and the first broken one is named. With a building, it also says whether the pack has a
// tile for every corner class the building meets.
//
// The Plat's plan (§4): "style-check, palette binding, the house style pack · packs · a failed pack does not load". The
// house's design pass (decision 4): style-check composes, it does not re-make. Its tiles are judged by lattice-lookup's
// pack laws, its palette by palette-binding's palette laws, and its roles must be exactly the plan's five, each bound
// to a colour of the palette. One verdict over the three, in that order.
//
// A style pack: {"v": 1, "style": NAME, "tiles": {USE: {"<class 1..20>": TILE NAME}}, "palette": {"v": 1, "colors":
// [{"id", "hex", "address", "names", "bound"}]}, "roles": {"wall", "trim", "roof", "door", "base": colour id}}. The
// palette is palette-binding's palette, byte for byte, so the same file feeds both gifts; the roles are the style's own
// paint, which a player's binding may change later.
//
//   node style-check.js load PACK.json               the pack's verdict: its uses' classes and its paint, role by role
//   node style-check.js check PACK.json BUILDING.json the verdict, and whether every corner class the building meets has a tile
//   node style-check.js --help
//
// style-check says whether a style pack loads and covers a building; it does NOT draw a tile, choose a style or a
// palette, name a colour (The Color does, once), place a building or touch the lattice.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.3';
const EDGE = 'style-check says whether a style pack loads and covers a building; it does NOT draw a tile, choose a style '
  + 'or a palette, name a colour (The Color does, once), place a building or touch the lattice.';
const ROLES = Object.freeze(['base', 'door', 'roof', 'trim', 'wall']);
const USES = Object.freeze(['barn', 'civic', 'factory', 'office', 'residence', 'store']);
const BOUNDS = Object.freeze(['explicit', 'measured']);
const PACK_KEYS = Object.freeze(['palette', 'roles', 'style', 'tiles', 'v']);
const PACK_KEYS_V2 = Object.freeze(['palette', 'roles', 'style', 'tiles', 'use_table', 'v']);   // v1.3: a v2 pack carries its use table
const C_KEYS = Object.freeze(['address', 'bound', 'hex', 'id', 'names']);
const COLORS_MAX = 64;
const NAMES_MAX = 267;
const RUNS_MAX = 65536;
const SPAN_MAX = 4096;          // a building's extent on any axis, in cells
const VERTS_MAX = 1 << 24;      // corners a census may visit
const NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const CLASS_KEY = /^(?:[1-9]|1[0-9]|20)$/;
const HEX = /^#[0-9a-f]{6}$/;
const ADDRESS = /^ok1:-?[0-9]\.[0-9]{3}\/-?[0-9]\.[0-9]{3}\/-?[0-9]\.[0-9]{3}$/;

// The class (0..21) of each of the 256 corner patterns under the cube's 48 symmetries — injected from lattice-lookup's
// own classify; conformance holds this table equal to it, pattern for pattern.
const CLASS_OF = Object.freeze([
  0, 1, 1, 2, 1, 2, 3, 4, 1, 3, 2, 4, 2, 4, 4, 5, 1, 2, 3, 4, 3, 4, 6, 7, 8, 9, 9, 10, 9, 10, 11, 12,
  1, 3, 2, 4, 8, 9, 9, 10, 3, 6, 4, 7, 9, 11, 10, 12, 2, 4, 4, 5, 9, 10, 11, 12, 9, 11, 10, 12, 13, 14, 14, 15,
  1, 3, 8, 9, 2, 4, 9, 10, 3, 6, 9, 11, 4, 7, 10, 12, 2, 4, 9, 10, 4, 5, 11, 12, 9, 11, 13, 14, 10, 12, 14, 15,
  3, 6, 9, 11, 9, 11, 13, 14, 6, 16, 11, 17, 11, 17, 14, 18, 4, 7, 10, 12, 10, 12, 14, 15, 11, 17, 14, 18, 14, 18, 19, 20,
  1, 8, 3, 9, 3, 9, 6, 11, 2, 9, 4, 10, 4, 10, 7, 12, 3, 9, 6, 11, 6, 11, 16, 17, 9, 13, 11, 14, 11, 14, 17, 18,
  2, 9, 4, 10, 9, 13, 11, 14, 4, 11, 5, 12, 10, 14, 12, 15, 4, 10, 7, 12, 11, 14, 17, 18, 10, 14, 12, 15, 14, 19, 18, 20,
  2, 9, 9, 13, 4, 10, 11, 14, 4, 11, 10, 14, 5, 12, 12, 15, 4, 10, 11, 14, 7, 12, 17, 18, 10, 14, 14, 19, 12, 15, 18, 20,
  4, 11, 10, 14, 10, 14, 14, 19, 7, 17, 12, 18, 12, 18, 15, 20, 5, 12, 12, 15, 12, 15, 18, 20, 12, 18, 15, 20, 15, 20, 20, 21
]);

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
const isInt = (x) => Number.isSafeInteger(x);

// ---- reading the caller's values (palette-binding v1.1's reader) ------------------------------------------------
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
/* >>> gift-block use-table · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* use-table: a use table's laws, read without running the caller's code (use-map's table, v1.2: v1 and v2 tables, the
   front-face column). Needs the caller-reader block above it (isObj, own, keys, record) and the host's no(reason, at).
   utReadTable(T) -> {ok: true, kinds: Map(kind -> role), uses: Map(use -> {bay, door, margin, slots, frontFace})} or the
   first broken law, by name. Every identifier is prefixed (UT_, ut) because a tenant may define its own USES, NAME or
   ROLES (style-check does). Tenants: use-map (S01.0233, the first slice of a style pack carrying its use table);
   style-check next. */
const UT_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const UT_USES = ['barn', 'civic', 'factory', 'office', 'residence', 'store'];
const UT_ROLES = ['door', 'trim'];
const UT_SLOTS = ['front_ground', 'front_upper', 'other_ground', 'other_upper'];
const UT_KINDS_MAX = 64;
const UT_WIDTH_MAX = 64;           // half-blocks
const UT_PITCH_MAX = 256;
const UT_MARGIN_MAX = 64;
const utIsEven = (x) => Number.isSafeInteger(x) && x % 2 === 0;
// Order: the table's keys (table-bad), its version (1 or 2), the kinds map key by key, then each use in order and,
// within a use, its keys in UTF-16 order (bay, door, front_face (v2 only), front_ground, front_upper, margin,
// other_ground, other_upper). A v2 use carries front_face, eave | gable | null; a v1 use carries none and reads as null.
const UT_USE_KEYS_V1 = ['bay', 'door', 'front_ground', 'front_upper', 'margin', 'other_ground', 'other_upper'];
const UT_USE_KEYS_V2 = ['bay', 'door', 'front_face', 'front_ground', 'front_upper', 'margin', 'other_ground', 'other_upper'];
function utReadTable(T) {
  const t = record(T, ['kinds', 'uses', 'v']);
  if (t === null) return no('table-bad');
  if (t.v !== 1 && t.v !== 2) return no('table-version');
  if (!isObj(t.kinds)) return no('table-bad', 'kinds');
  const kk = keys(t.kinds);
  if (kk === null || kk.length < 1 || kk.length > UT_KINDS_MAX) return no('table-bad', 'kinds');
  const kinds = new Map();
  for (const k of kk) {
    if (!UT_NAME.test(k)) return no('kind-bad', k);
    const v = record(own(t.kinds, k), ['role']);
    if (v === null || typeof v.role !== 'string' || !UT_ROLES.includes(v.role)) return no('kind-bad', k);
    kinds.set(k, v.role);
  }
  if (!isObj(t.uses)) return no('table-bad', 'uses');
  const uk = keys(t.uses);
  if (uk === null || uk.length !== UT_USES.length || !uk.every((x, i) => x === UT_USES[i])) return no('table-uses-bad');
  const uses = new Map();
  for (const u of UT_USES) {
    const e = record(own(t.uses, u), t.v === 2 ? UT_USE_KEYS_V2 : UT_USE_KEYS_V1);
    if (e === null) return no('use-entry-bad', u);
    const bay = record(e.bay, ['kind', 'width']);
    if (bay === null || !kinds.has(bay.kind) || !utWidthOk(bay.width)) return no('bay-bad', u);
    const door = record(e.door, ['at', 'kind', 'width']);
    if (door === null || (door.at !== 'centre' && door.at !== 'end') || kinds.get(door.kind) !== 'door' || !utWidthOk(door.width)) {
      return no('door-bad', u);
    }
    const frontFace = t.v === 2 ? e.front_face : null;
    if (frontFace !== null && frontFace !== 'eave' && frontFace !== 'gable') return no('front-face-bad', u);
    const slots = {};
    for (const s of UT_SLOTS.slice(0, 2)) { const x = utReadSlot(e[s], kinds); if (x === null) return no('slot-bad', [u, s]); slots[s] = x; }
    if (!isInt(e.margin) || e.margin < 0 || e.margin > UT_MARGIN_MAX) return no('margin-bad', u);
    for (const s of UT_SLOTS.slice(2)) { const x = utReadSlot(e[s], kinds); if (x === null) return no('slot-bad', [u, s]); slots[s] = x; }
    uses.set(u, { bay: { kind: bay.kind, width: bay.width }, door: { at: door.at, kind: door.kind, width: door.width }, margin: e.margin, slots, frontFace });
  }
  return { ok: true, kinds, uses };
}
const utWidthOk = (w) => utIsEven(w) && w >= 2 && w <= UT_WIDTH_MAX;
function utReadSlot(o, kinds) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null) return null;
  const shape = k.join(',');
  if (shape === 'layout') { const x = record(o, ['layout']); return x !== null && x.layout === 'none' ? { layout: 'none' } : null; }
  if (shape === 'kind,layout,width') {
    const x = record(o, ['kind', 'layout', 'width']);
    if (x === null || x.layout !== 'one' || !kinds.has(x.kind) || !utWidthOk(x.width)) return null;
    return { layout: 'one', kind: x.kind, width: x.width };
  }
  if (shape === 'kind,layout,pitch,width') {
    const x = record(o, ['kind', 'layout', 'pitch', 'width']);
    if (x === null || x.layout !== 'even' || !kinds.has(x.kind) || !utWidthOk(x.width)) return null;
    if (!utIsEven(x.pitch) || x.pitch < x.width || x.pitch > UT_PITCH_MAX) return null;   // kills: UM-pitch (openings never overlap)
    return { layout: 'even', kind: x.kind, width: x.width, pitch: x.pitch };
  }
  return null;
}
/* <<< gift-block use-table <<< */

// ---- the tiles: lattice-lookup's pack laws ------------------------------------------------------------------------
function readTiles(T) {
  // key by key, in UTF-16 order: each key's law, then its value, before the next key is touched (read 1 f3)
  const us = keys(T);
  if (us === null) return no('pack-bad', 'tiles');
  const uses = new Map();
  for (const u of us) {
    if (!USES.includes(u)) return no('pack-use-bad', u);
    const t = own(T, u);   // kills: SC21 (read after its key is judged, not snapshotted first)
    if (!isObj(t)) return no('pack-bad', u);
    const ks = keys(t);
    if (ks === null) return no('pack-bad', u);
    const set = [];
    for (const k of ks) {
      if (!CLASS_KEY.test(k)) return no('pack-class-bad', [u, k]);   // kills: SC3
      if (!str(own(t, k), NAME)) return no('pack-tile-bad', [u, k]);
      set.push(Number(k));
    }
    uses.set(u, Object.freeze(set.sort((a, b) => a - b)));
  }
  return { ok: true, uses };
}

// ---- the palette: palette-binding's palette laws ------------------------------------------------------------------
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
    if (!str(c.id, NAME) || !str(c.hex, HEX) || !str(c.address, ADDRESS)) return no('color-bad', i);
    if (typeof c.bound !== 'string' || !BOUNDS.includes(c.bound)) return no('color-bad', i);   // kills: SC4
    const N = list(c.names, 1, NAMES_MAX);
    if (N === null) return no('color-bad', i);
    const seen = new Set();
    for (const nm of N) {
      if (typeof nm !== 'string' || !KNOWN.has(nm) || seen.has(nm)) return no('color-bad', i);
      seen.add(nm);
    }
    if (prev !== null && !(prev < c.id)) return no('colors-not-canonical', i);
    prev = c.id;
    byId.set(c.id, Object.freeze({ id: c.id, hex: c.hex, address: c.address, names: Object.freeze(N) }));
  }
  return { ok: true, byId };
}

// ---- the pack ------------------------------------------------------------------------------------------------------
// readPack(P) -> {ok, style, uses: Map(use -> classes), paint: {role: {id, hex, address, names, honest}}} or a refusal.
// The order: the pack's shape, its style name and its tiles' shape, its version; then the tiles; then the roles' shape;
// then the palette; then each role, in the order base, door, roof, trim, wall, bound to a palette colour.
function readPack(P) {
  // v1.3: a pack's keys are the v1 five, or those and use_table (v2); the version must agree with the keys
  const k = isObj(P) ? keys(P) : null;
  const carries = k !== null && k.includes('use_table');
  const R = record(P, carries ? PACK_KEYS_V2 : PACK_KEYS);
  if (R === null) return no('pack-bad');
  if (!str(R.style, NAME)) return no('pack-bad', 'style');
  if (!isObj(R.tiles)) return no('pack-bad', 'tiles');
  if (R.v !== (carries ? 2 : 1)) return no('pack-version');   // kills: SC5 (shape before version, as lattice-lookup reads a pack)
  const t = readTiles(R.tiles);
  if (!t.ok) return t;
  const roles = record(R.roles, ROLES);
  if (roles === null) return no('roles-bad');
  const p = readPalette(R.palette);   // kills: SC6 (the tiles and the roles' shape before the palette)
  if (!p.ok) return p;
  const paint = {};
  for (const r of ROLES) {
    if (typeof roles[r] !== 'string' || !p.byId.has(roles[r])) return no('role-unbound', r);
    const c = p.byId.get(roles[r]);
    paint[r] = { id: c.id, hex: c.hex, address: c.address, names: c.names.slice(), honest: c.names.join(' or ') };
  }
  if (!carries) return { ok: true, style: R.style, uses: t.uses, paint };
  // the use table, judged last by the house's one reader (the use-table block), handed on in canonical form
  const ut = utReadTable(R.use_table);
  if (!ut.ok) return no('use-table-bad', { reason: ut.reason, at: ut.at });
  const text = canonical(R.use_table);
  if (text === null) return no('use-table-bad', { reason: 'table-bad', at: null });
  return { ok: true, style: R.style, uses: t.uses, paint, useTable: JSON.parse(text) };
}

// ---- a building's corners (lattice-lookup's census) ---------------------------------------------------------------
// readRuns(B): a folded building (massing-store's answer) or any object carrying `use` and `runs`; only those two fields
// are read. runs: [r, c, lo, hi] safe integers, r, c >= 0, lo < hi, in column order then height, disjoint in a column.
function readRuns(B) {
  if (!isObj(B)) return no('building-bad');
  const use = own(B, 'use');
  if (typeof use !== 'string' || !USES.includes(use)) return no('use-bad');
  const R = list(own(B, 'runs'), 1, RUNS_MAX);
  if (R === null) return no('runs-bad');
  const cols = new Map();
  let prev = null, r0 = Infinity, c0 = Infinity, r1 = -1, c1 = -1, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < R.length; i++) {
    const x = list(R[i], 4, 4);
    if (x === null || !x.every(isInt)) return no('run-bad', i);
    const [r, c, lo, hi] = x;
    if (r < 0 || c < 0 || lo >= hi) return no('run-bad', i);
    if (prev !== null && (r < prev[0] || (r === prev[0] && c < prev[1]) || (r === prev[0] && c === prev[1] && lo < prev[2]))) {
      return no('runs-not-canonical', i);
    }
    prev = [r, c, hi];
    const k = r + ',' + c;
    if (!cols.has(k)) cols.set(k, []);
    cols.get(k).push([lo, hi]);
    r0 = Math.min(r0, r); c0 = Math.min(c0, c); r1 = Math.max(r1, r); c1 = Math.max(c1, c); z0 = Math.min(z0, lo); z1 = Math.max(z1, hi);
  }
  if (r1 - r0 + 1 > SPAN_MAX || c1 - c0 + 1 > SPAN_MAX || z1 - z0 > SPAN_MAX) return no('building-too-big');
  if ((r1 - r0 + 2) * (c1 - c0 + 2) * (z1 - z0 + 1) > VERTS_MAX) return no('building-too-big');
  return { ok: true, use, cols, box: [r0, c0, z0, r1 + 1, c1 + 1, z1] };
}

const filledAt = (cols, r, c, z) => { const runs = cols.get(r + ',' + c); if (!runs) return false; for (const [lo, hi] of runs) { if (z < lo) return false; if (z < hi) return true; } return false; };

function census(R) {
  const [r0, c0, z0, r1, c1, z1] = R.box;
  const first = new Map();
  for (let r = r0 - 1; r < r1; r++) for (let c = c0 - 1; c < c1; c++) for (let z = z0 - 1; z < z1; z++) {
    let P = 0;
    for (let i = 0; i < 8; i++) if (filledAt(R.cols, r + ((i >> 1) & 1), c + (i & 1), z + (i >> 2))) P |= 1 << i;
    if (P === 0 || P === 255) continue;
    const k = CLASS_OF[P];
    if (!first.has(k)) first.set(k, [r, c, z]);
  }
  return [...first.entries()].sort((a, b) => a[0] - b[0]);
}

// ---- the answers ---------------------------------------------------------------------------------------------------
function face(p) {
  const uses = {};
  for (const [u, s] of p.uses) uses[u] = s.slice();
  const out = { ok: true, style: p.style, uses, paint: p.paint };
  if (p.useTable !== undefined) out.use_table = p.useTable;   // v1.3
  return out;
}

// load(pack) -> {ok: true, style, uses: {use: [class, ...]}, paint: {role: {id, hex, address, names, honest}}} or a refusal
function load(pack) {
  const p = readPack(pack);
  return p.ok ? face(p) : p;
}

// check(pack, B) -> load's answer plus coverage: {use, complete, covered, missing: [{class, first}]}, or a refusal; the
// pack is judged before the building.
function check(pack, B) {
  const p = readPack(pack);
  if (!p.ok) return p;
  const R = readRuns(B);
  if (!R.ok) return R;
  const met = census(R);
  const have = new Set(p.uses.get(R.use) || []);   // kills: SC7 (the building's own use, not any use)
  const missing = met.filter(([k]) => !have.has(k)).map(([k, first]) => ({ class: k, first }));
  const out = face(p);
  out.coverage = { use: R.use, complete: missing.length === 0, covered: met.length - missing.length, missing };
  return out;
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

const api = { load, check, canonical, ROLES, USES, CLASS_OF, ISCC_NBS, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['style-check'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'style-check ' + VERSION,
    '  node style-check.js load PACK.json                 does the style pack load: its uses\' classes and its paint',
    '  node style-check.js check PACK.json BUILDING.json  and does it have a tile for every corner class the building meets',
    '  exit 0 loaded (check: covered) · 1 check: a class has no tile (named) · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  const want = { load: 2, check: 3 }[argv[0]];
  if (!want || argv.length !== want) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const fs = require('fs');
  const read = (f) => { try { return { ok: true, doc: JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch (e) { return no('unreadable', f); } };
  // the pack is read and judged before the building's file is opened, so its first broken law wins as in the API
  const a = read(argv[1]);
  let r = a.ok ? load(a.doc) : a;   // kills: SC8
  if (r.ok && argv[0] === 'check') { const b = read(argv[2]); r = b.ok ? check(a.doc, b.doc) : b; }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = argv[0] === 'check' && !r.coverage.complete ? 1 : 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
