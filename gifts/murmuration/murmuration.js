#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// murmuration — a flock whose shape nobody wrote. Say what one bird minds and it flies some hundreds of them together: each keeps off the ones too near, keeps in with the few nearest it (by count, however far
// off they are), goes the way they're going, leans when they lean, and stays over its roost. The sheets and ropes and the turns that run through it come out of that. It's also told in measurements, so you
// can hold it up against real flocks.
//
//   node murmuration.js fly CASE.json   CASE {"seed", "n", "steps", "bird": {...}, "home": {"across", "holds", "level"}}
//
// Twenty steps to the second. Only plus, minus, times, divide and square root, in one fixed order, so the same case gives the same flock to the last bit on every machine, however many steps are taken at a time.
// murmuration flies a flock whose shape nobody wrote, each bird minding the few nearest it; it does NOT draw it, know a hawk, a tree or the wind, or keep the flock's long side where it was through a turn, as real starlings do.
//
// MIT License. No dependencies. No network, no clock, no randomness but the seed's, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = "murmuration flies a flock whose shape nobody wrote, each bird minding the few nearest it; it does NOT draw it, know a hawk, a tree or the wind, or keep the flock's long side where it was through a turn, as real starlings do.";
const LIMITS = Object.freeze({ n: 1000, steps: 20000, work: 2000000, seed: 4294967295 });
// what one bird is, and the least and most each may be
const BIRD = Object.freeze({ along: [0, 1000], blind: [-1, 1], eases: [0.05, 100], far: [1, 1000], fidget: [0, 100], glide: [0.5, 100], in: [0, 1000], lean: [0, 1000], minds: [1, 50], off: [0, 1000], rolls_in: [0, 1000], rolls_out: [0, 1000], soft: [0.01, 100], speed: [1, 100], touch: [0, 10] });
const HOME = Object.freeze({ across: [1, 10000], holds: [0, 1000], level: [0, 1000] });
// a starling over Rome: Hildenbrandt, Carere and Hemelrijk 2010 (Behavioral Ecology 21:1349), but for off, lean and home, turned until the flock measured like the ones filmed there in a sky this small
const STARLING = Object.freeze({ bird: Object.freeze({ along: 6.25, blind: -0.7071, eases: 1, far: 60, fidget: 0.125, glide: 3.3, in: 12.5, lean: 5, minds: 6.5, off: 20, rolls_in: 10, rolls_out: 1, soft: 1.37, speed: 10, touch: 0.2 }), home: Object.freeze({ across: 10, holds: 1, level: 1.2 }) });
const DT = 1 / 20, PARTS = 5, G = 9.8, MOST = 0.35, sqrt = Math.sqrt;
function no(law) { return { ok: false, law, at: null }; }

// ---- reading the caller's values: the house's caller-reader, stamped from its one source ----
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

// ---- canonical JSON of a plain value: the house's plain-canonical, stamped from its one source ----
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

// ---- writing the answer: the house's full-write, stamped from its one source ----
/* >>> gift-block full-write · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* full-write: write a whole answer to stdout, all of it or none of it. Node reports a write to a regular file that
   only partly fit (a full disk, a file-size limit, a quota) as a success and drops the count, so into a regular file
   the bytes are counted here, and an answer that did not all fit is taken back out, but only when the file grew by
   exactly what this run wrote: then nothing that was there before and nothing another writer added is removed.
   Into a pipe or a terminal the answer is one write. A reader that has gone away (EPIPE) is not an error. Any other
   failure to write sets process.exitCode to failCode and says so in one line on stderr, prefixed with name.
   Never throws. The shape is cosine-fold's emit() (the cosine-fold Gift, Plumb v2).
   Joins: cosine-fold's emit() (the same logic, left in place: its bytes are the blessed ones). */
function fullWrite(text, failCode, name) {
  var fs = require("fs"), st = null, said = false;
  function failed(e, kept) {
    if (said || (e && e.code === "EPIPE")) return;
    said = true;
    var what = kept === 0 ? ": nothing was kept" : (kept > 0 ? ": a partial file may remain" : "");
    try { process.stderr.write(name + ": cannot write the whole output (" + ((e && e.code) || "error") + ")" + what + "\n"); } catch (x) {}
    process.exitCode = failCode;
  }
  try { st = fs.fstatSync(1); } catch (x) {}
  if (st && st.isFile()) {
    var buf = Buffer.from(String(text), "utf8"), off = 0;
    try {
      while (off < buf.length) {
        var n = fs.writeSync(1, buf, off, buf.length - off);
        if (!(n > 0)) { var short = new Error("short write"); short.code = "EIO"; throw short; }
        off += n;
      }
    } catch (e) {
      var kept = off;
      try { if (off > 0 && fs.fstatSync(1).size === st.size + off) { fs.ftruncateSync(1, st.size); kept = 0; } } catch (x) {}
      failed(e, kept);
    }
    return;
  }
  process.stdout.on("error", function (e) { failed(e); });
  process.stdout.write(String(text), function (e) { if (e) failed(e); });
}
/* <<< gift-block full-write <<< */

const whole = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const real = (v, [lo, hi]) => typeof v === 'number' && v >= lo && v <= hi;      // NaN and the infinities pass neither

// read(case) -> {ok, ...} with plain copies of everything, or the first broken law
function read(c0) {
  const o = record(c0, ['bird', 'home', 'n', 'seed', 'steps']);
  if (o === null) return no('shape');
  if (!whole(o.seed, 1, LIMITS.seed)) return no('seed');
  if (!whole(o.n, 1, LIMITS.n)) return no('n');
  if (!whole(o.steps, 0, LIMITS.steps) || o.n * o.steps > LIMITS.work) return no('steps');
  const bird = record(o.bird, Object.keys(BIRD)), home = record(o.home, Object.keys(HOME));
  if (bird === null || !Object.keys(BIRD).every((k) => real(bird[k], BIRD[k]))) return no('bird');
  if (home === null || !Object.keys(HOME).every((k) => real(home[k], HOME[k]))) return no('home');
  return { ok: true, seed: o.seed, n: o.n, steps: o.steps, bird, home };
}

// open(case) -> {ok, n, p, v, lean, t, step()}: a flock in the air over its roost, three numbers a bird in p (metres from the roost: x, y, up) and in v (metres a second), and its lean as a cosine and a sine.
// A game steps it itself; `steps` is not taken here
function open(c0) {
  const o = read(c0);
  if (!o.ok) return o;
  const { n, bird: B, home: H } = o;
  let x = o.seed;
  const roll = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const p = new Float64Array(3 * n), v = new Float64Array(3 * n), lean = new Float64Array(2 * n), see = new Float64Array(n), push = new Float64Array(3 * n), copy = new Float64Array(n);
  const box = 0.7 * sqrt(n);
  for (let i = 0; i < n; i++) {
    p[3 * i] = (roll() - 0.5) * box; p[3 * i + 1] = (roll() - 0.5) * box; p[3 * i + 2] = (roll() - 0.5) * box * 0.4;
    v[3 * i] = B.speed; v[3 * i + 1] = roll() - 0.5; lean[2 * i] = 1; see[i] = 4;
  }

  // who is within `wide` of bird i, by their numbers, lowest first. The squares of the sky only save looking: the sums below are always taken in this one order, so they never show in the answer
  const next = new Int32Array(n), found = new Int32Array(n); let first = new Map(), cs = 1;
  const cell = (q) => Math.max(-500, Math.min(500, Math.floor(q / cs))), key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + (c + 512);
  function lay() {
    let mean = 0; for (let i = 0; i < n; i++) mean += see[i];
    cs = Math.max(1.5, Math.min(10, 1.2 * mean / n)); first = new Map();
    for (let i = n - 1; i >= 0; i--) { const k = key(cell(p[3 * i]), cell(p[3 * i + 1]), cell(p[3 * i + 2])), f = first.get(k); next[i] = f === undefined ? -1 : f; first.set(k, i); }
  }
  function near(i, wide) {
    const X = p[3 * i], Y = p[3 * i + 1], Z = p[3 * i + 2], most = wide * wide; let m = 0;
    const look = (j) => { if (j === i) return; const a = p[3 * j] - X, b = p[3 * j + 1] - Y, c = p[3 * j + 2] - Z, q = a * a + b * b + c * c; if (q > most || q === 0) return; let k = m++; while (k > 0 && found[k - 1] > j) { found[k] = found[k - 1]; k--; } found[k] = j; };
    const a0 = cell(X - wide), a1 = cell(X + wide), b0 = cell(Y - wide), b1 = cell(Y + wide), c0 = cell(Z - wide), c1 = cell(Z + wide);
    if ((a1 - a0 + 1) * (b1 - b0 + 1) * (c1 - c0 + 1) > n) { for (let j = 0; j < n; j++) look(j); return m; }
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) for (let c = c0; c <= c1; c++) { let j = first.get(key(a, b, c)); if (j !== undefined) for (; j >= 0; j = next[j]) look(j); }
    return m;
  }

  // what each one wants to do, from where everybody is now
  function mind() {
    lay();
    for (let i = 0; i < n; i++) {
      const X = p[3 * i], Y = p[3 * i + 1], Z = p[3 * i + 2], a = v[3 * i], b = v[3 * i + 1], c = v[3 * i + 2], sp = sqrt(a * a + b * b + c * c) || 1, ex = a / sp, ey = b / sp, ez = c / sp, r = see[i], all = near(i, 2 * r);
      let m = 0, ms = 0, sx = 0, sy = 0, sz = 0, cx = 0, cy = 0, cz = 0, ax = 0, ay = 0, az = 0, gx = 0, gy = 0, gz = 0, ln = 0;
      for (let k = 0; k < all; k++) {
        const j = found[k], dx = p[3 * j] - X, dy = p[3 * j + 1] - Y, dz = p[3 * j + 2] - Z, d = sqrt(dx * dx + dy * dy + dz * dz), ux = dx / d, uy = dy / d, uz = dz / d;
        gx += ux; gy += uy; gz += uz;                                                   // which side everybody's on, out to twice as far as it looks
        if (d > r) continue;
        m++; const o1 = d <= B.touch ? 0 : (d - B.touch) / B.soft, o2 = o1 * o1, w = 1 / (1 + o2 + o2 * o2 / 2);
        sx -= w * ux; sy -= w * uy; sz -= w * uz;                                        // keep off, hard when near and softly farther out
        if (!(ux * ex + uy * ey + uz * ez > B.blind)) continue;                        // it can't see straight behind itself
        ms++; if (d > B.touch) { cx += dx; cy += dy; cz += dz; }                          // keep in
        const vx = v[3 * j], vy = v[3 * j + 1], vz = v[3 * j + 2], e = 1 / (sqrt(vx * vx + vy * vy + vz * vz) || 1);
        ax += vx * e - ex; ay += vy * e - ey; az += vz * e - ez; ln += lean[2 * j + 1];     // go along, and lean when they lean
      }
      // how far it looks follows how many it finds there: about the same number of them are minded, close together or strung out
      const few = 1 - m / B.minds; see[i] = Math.max(0.6, Math.min(B.far, m ? r + r * 0.2 * (few > -1 ? few : -1) : r * 1.3));
      let fx = 0, fy = 0, fz = 0;
      if (m) { fx = B.off * sx / m; fy = B.off * sy / m; fz = B.off * sz / m; }
      const edge = all ? sqrt(gx * gx + gy * gy + gz * gz) / all : 0;                     // near nothing inside a flock, and more than half at its edge: the ones at the edge pull in
      if (ms) { const k = edge * B.in / ms, l = B.along / ms; fx += k * cx + l * ax; fy += k * cy + l * ay; fz += k * cz + l * az; }
      const back = (B.speed - sp) / B.eases; fx += back * ex; fy += back * ey; fz += back * ez;
      // home: past the edge of the sky over its roost it turns back, harder the farther past and the more it's heading out; and it keeps to its own height
      const far = sqrt(X * X + Y * Y), h = sqrt(ex * ex + ey * ey) || 1e-9, lx = -ey / h, ly = ex / h;
      if (far > H.across) { const nx = X / far, ny = Y / far, w = H.holds * (far - H.across) * ((ex * nx + ey * ny + 1) / 2) * (lx * nx + ly * ny > 0 ? -1 : 1); fx += w * lx; fy += w * ly; }
      fz -= H.level * Z;
      fx += B.fidget * (roll() * 2 - 1); fy += B.fidget * (roll() * 2 - 1); fz += B.fidget * (roll() * 2 - 1);
      push[3 * i] = fx; push[3 * i + 1] = fy; push[3 * i + 2] = fz; copy[i] = ms ? B.lean * (ln / ms - lean[2 * i + 1]) : 0;
    }
  }

  // a bird turns by leaning: its lift tips over and pulls it round, and it sinks a little while it does
  function fly(dt) {
    const drag = G / B.glide, still = 1 / (B.speed * B.speed);
    for (let i = 0; i < n; i++) {
      let a = v[3 * i], b = v[3 * i + 1], c = v[3 * i + 2];
      const sp = sqrt(a * a + b * b + c * c) || 1, ex = a / sp, ey = b / sp, ez = c / sp, h = sqrt(ex * ex + ey * ey) || 1e-9, lx = -ey / h, ly = ex / h, ux = -ez * ex / h, uy = -ez * ey / h;
      const c0 = lean[2 * i], s0 = lean[2 * i + 1], want = (B.rolls_in * (push[3 * i] * lx + push[3 * i + 1] * ly) - B.rolls_out * s0 + copy[i]) * dt, by = want > MOST ? MOST : want < -MOST ? -MOST : want;
      const c1 = c0 - s0 * by, s1 = s0 + c0 * by, one = 1 / sqrt(c1 * c1 + s1 * s1); let co = c1 * one, si = s1 * one;
      if (co < 0.2) { co = 0.2; si = si > 0 ? 0.9797958971132712 : -0.9797958971132712; }      // never past about 78 degrees
      lean[2 * i] = co; lean[2 * i + 1] = si;
      const q = sp * sp * still, up = q * G, dr = drag * (1 - q);
      a += dt * (push[3 * i] + up * (ux * co + lx * si) + dr * ex); b += dt * (push[3 * i + 1] + up * (uy * co + ly * si) + dr * ey); c += dt * (push[3 * i + 2] + up * h * co + dr * ez - G);
      v[3 * i] = a; v[3 * i + 1] = b; v[3 * i + 2] = c; p[3 * i] += a * dt; p[3 * i + 1] += b * dt; p[3 * i + 2] += c * dt;
    }
  }
  let t = 0;
  return { ok: true, n, p, v, lean, get t() { return t; }, step() { mind(); for (let k = 0; k < PARTS; k++) fly(DT / PARTS); t++; } };
}

// measure(p, v, reach) -> the flock told in the measurements people take of real ones, for its biggest piece (birds linked when they're nearer than `reach` metres; two as big, the one with the lowest-numbered bird).
// Metres: `apart` the middle one of how far off each one's nearest is; `long`, `wide`, `thick` of a slab that spreads as they do. `one_way` 0 to 1. `going` and `side` point the way it flies and its long side
function measure(p, v, reach) {
  const n = p.length / 3, seen = new Uint8Array(n), most = reach * reach; let who = [], pieces = 0;
  const apart2 = (i, j) => { const x = p[3 * i] - p[3 * j], y = p[3 * i + 1] - p[3 * j + 1], z = p[3 * i + 2] - p[3 * j + 2]; return x * x + y * y + z * z; };
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    const q = [i]; seen[i] = 1; pieces++;
    for (let h = 0; h < q.length; h++) for (let j = 0; j < n; j++) if (!seen[j] && apart2(q[h], j) < most) { seen[j] = 1; q.push(j); }
    if (q.length > who.length) who = q;
  }
  who.sort((a, b) => a - b);
  const N = who.length, c = [0, 0, 0], s = [0, 0, 0], gap = [];
  for (const i of who) {
    const a = v[3 * i], b = v[3 * i + 1], d = v[3 * i + 2], e = sqrt(a * a + b * b + d * d) || 1;
    c[0] += p[3 * i] / N; c[1] += p[3 * i + 1] / N; c[2] += p[3 * i + 2] / N; s[0] += a / e / N; s[1] += b / e / N; s[2] += d / e / N;
    let best = Infinity; for (const j of who) if (j !== i) { const q = apart2(i, j); if (q < best) best = q; }
    if (best < Infinity) gap.push(sqrt(best));
  }
  let a = 0, b = 0, d = 0, z = 0;
  for (const i of who) { const x = p[3 * i] - c[0], y = p[3 * i + 1] - c[1], h = p[3 * i + 2] - c[2]; a += x * x / N; b += x * y / N; d += y * y / N; z += h * h / N; }
  const mid = (a + d) / 2, half = (a - d) / 2, off = sqrt(half * half + b * b), turn = off > 0 ? half / off : 1, flat = sqrt(s[0] * s[0] + s[1] * s[1]) || 1;
  gap.sort((x, y) => x - y);
  return { n: N, pieces, at: c, apart: gap.length ? gap[gap.length >> 1] : null, long: sqrt(20 * (mid + off)), wide: sqrt(20 * Math.max(0, mid - off)), thick: sqrt(20 * z),
    one_way: sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]), going: [s[0] / flat, s[1] / flat], side: [sqrt(Math.max(0, (1 + turn) / 2)), (b < 0 ? -1 : 1) * sqrt(Math.max(0, (1 - turn) / 2))] };
}

// fly(case) -> {ok, birds: [[x, y, up, vx, vy, vup]], flock}: whole millimetres and millimetres a second; one_way, going and side in thousandths. The flock is measured with birds linked nearer than 6 metres
const mm = (x) => Math.floor(x * 1000 + 0.5);
function fly(c0) {
  const o = read(c0);
  if (!o.ok) return o;
  const f = open(c0); for (let k = 0; k < o.steps; k++) f.step();
  const birds = []; for (let i = 0; i < f.n; i++) birds.push([f.p[3 * i], f.p[3 * i + 1], f.p[3 * i + 2], f.v[3 * i], f.v[3 * i + 1], f.v[3 * i + 2]].map(mm));
  const m = measure(f.p, f.v, 6);
  return { ok: true, birds, flock: { n: m.n, pieces: m.pieces, at: m.at.map(mm), apart: m.apart === null ? null : mm(m.apart), long: mm(m.long), wide: mm(m.wide), thick: mm(m.thick), one_way: mm(m.one_way), going: m.going.map(mm), side: m.side.map(mm) } };
}

const api = { open, fly, measure, canonical, BIRD, HOME, STARLING, LIMITS, STEPS_A_SECOND: 20, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['murmuration'] = api; }

function cli() {
  const HELP = [
    'murmuration ' + VERSION + ' — a flock whose shape nobody wrote (MIT, zero dependencies)',
    '  node murmuration.js fly CASE.json   {"seed": 1.., "n": 1..1000, "steps": 0..20000, "bird": {...}, "home": {"across", "holds", "level"}}',
    '  twenty steps to the second; n times steps at most 2,000,000',
    '  node murmuration.js starling        prints a bird and a home to start from: a starling over its roost',
    '  answers {"birds": [[x, y, up, vx, vy, vup]] in millimetres, "flock": its biggest piece, measured}',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'murmuration'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (argv[0] === 'starling' && argv.length === 1) { process.exitCode = 0; fullWrite(canonical({ bird: STARLING.bird, home: STARLING.home }) + '\n', 1, 'murmuration'); return; }
  if (argv[0] !== 'fly' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try { r = fly(JSON.parse(require('fs').readFileSync(argv[1], 'utf8'))); } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'murmuration');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
