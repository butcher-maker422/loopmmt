#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* free-flight.js — where an eye goes: it hovers, glides, lands, walks and jumps, and it's never under the ground.

   WHY THIS EXISTS. Flying about is the same everywhere, and everybody writes it again, usually with the ground forgotten and the speed tied to how fast the machine draws. This is that,
   once, with no page and no clock: hand it an eye, what's held down and how long went by, and it hands back the eye. The numbers are the ones a builder's hands already know.

   THE EYE. {at: [x, up, z], yaw, pitch, v: [x, up, z], flying}. Metres, seconds, radians. Yaw 0 looks along -z and grows to the right; pitch 0 is level and grows upward.
     start(at, yaw, pitch) -> an eye in the air, still            look(eye, right, down) -> turned by exactly that, never past straight up or straight down
     step(eye, held, dt, world) -> the eye dt seconds on          rise(from, to, part) -> an eye between two, part 0 to 1, gentle at both ends
     keep(eye, world) -> the eye, brought up to where it could stand and inside the box
     taps(was, key, now) -> {state, twice}: two quick taps of the same key (now in milliseconds)
   HELD. {ahead, back, left, right, up, down, fast}: each true, or a share from 0 to 1 for a stick pushed part way.
   THE WORLD. {floor(x, z) -> how high the feet would be there, or null where there's nothing; box: [[x, up, z], [x, up, z]]; speed: 1; still: false; tall: 1.62}
     Flying, ahead is over the ground and never down the way you're looking. Nothing held, it hovers. Come down onto the floor and you're on your feet. On its feet it walks, falls and jumps.
     A floor more than a knee higher than the feet is a wall: it stops you, and you slide along it. `still`: starts and stops are at once, for whoever a glide makes ill.
   BY THE GROUND, the other way of moving, with a spot of ground [x, up, z] to hold on to:
     drag(eye, was, now) -> the ground that was under the hand is under it still       around(eye, spot, turn, tilt) -> round that spot, as far off as before       closer(eye, spot, by) -> `by` of the way it was
   Library: require('./free-flight.js')       Browser: window.ForestGifts['free-flight']       node free-flight.js --selftest

   EDGE: free-flight says where an eye goes; it does NOT read a key, a mouse or a clock, draw anything, or know what it's flying over beyond how high the floor is. */
(function (root) {
  'use strict';
  // metres and seconds: a builder's game's own flight, walk and jump. EASE is how quickly it takes up the speed that's asked for, by the second
  const FLY = 10.92, FAST = 21.6, LIFT = 7.5, WALK = 4.32, RUN = 5.6, GRAVITY = 28, JUMP = 8.4, EASE = 9, TALL = 1.62, KNEE = 0.6, REACH = 0.2, FLAT = Math.PI / 2 - 0.001, QUICK = 300;
  const share = (x) => (x === true ? 1 : typeof x === 'number' && x > 0 ? Math.min(1, x) : 0), hold = (x, a, b) => Math.max(a, Math.min(b, x));
  const start = (at, yaw, pitch) => { if (!Array.isArray(at) || at.length !== 3 || !at.every(Number.isFinite)) throw new Error('free-flight: an eye is three numbers'); return { at: at.slice(), yaw: yaw || 0, pitch: hold(pitch || 0, -FLAT, FLAT), v: [0, 0, 0], flying: true }; };
  const look = (e, right, down) => Object.assign({}, e, { yaw: e.yaw + right, pitch: hold(e.pitch - down, -FLAT, FLAT) });
  const tallOf = (w) => w.tall || TALL;
  function keep(e, w) {
    const at = e.at.map((x, i) => hold(x, w.box[0][i], w.box[1][i])), f = w.floor(at[0], at[2]); if (f !== null) at[1] = Math.max(at[1], f + tallOf(w)); return Object.assign({}, e, { at });
  }
  function step(e, held, dt, w) {
    if (!(dt > 0)) return e;
    const h = (k) => share(held[k]), a = h('ahead') - h('back'), s = h('right') - h('left'), far = Math.max(1, Math.hypot(a, s)), up = h('up') - h('down'), times = w.speed || 1, quick = (e.flying ? (held.fast ? FAST : FLY) : held.fast ? RUN : WALK) * (e.flying ? times : 1), tall = tallOf(w);
    const sin = Math.sin(e.yaw), cos = Math.cos(e.yaw), want = [((sin * a + cos * s) / far) * quick, up * LIFT * times * (held.fast ? 2 : 1), ((-cos * a + sin * s) / far) * quick];
    // Speed and place both by what an easing comes to over the whole of dt, and in short lengths, so a slow machine flies the same flight and never through a wall
    const n = Math.max(1, Math.ceil(dt * Math.max(1, quick, Math.abs(want[1]), Math.abs(e.v[0]), Math.abs(e.v[1]), Math.abs(e.v[2])) / REACH)), t = dt / n, part = w.still ? 1 : 1 - Math.exp(-EASE * t), at = e.at.slice(), v = e.v.slice(); let flying = e.flying;
    for (let i = 0; i < n; i++) {
      const go = [0, 0, 0]; for (const k of flying ? [0, 1, 2] : [0, 2]) { go[k] = w.still ? want[k] * t : want[k] * t + ((v[k] - want[k]) * part) / EASE; v[k] += (want[k] - v[k]) * part; }
      for (const k of [0, 2]) { const to = at.slice(); to[k] = hold(at[k] + go[k], w.box[0][k], w.box[1][k]); const f = w.floor(to[0], to[2]); if (f !== null && f + tall > at[1] + KNEE) { v[k] = 0; continue; } at[k] = to[k]; }
      const f = w.floor(at[0], at[2]), stand = f === null ? null : f + tall;
      if (flying) { at[1] = Math.min(w.box[1][1], at[1] + go[1]); if (stand !== null && at[1] <= stand) { const down = go[1] < 0; at[1] = stand; if (down) { v[1] = 0; flying = false; } } else if (at[1] < w.box[0][1]) { at[1] = w.box[0][1]; v[1] = 0; } }
      else if (stand === null) { flying = true; v[1] = 0; }                                    // walked off the edge of everything: you're in the air
      else {
        const on = at[1] <= stand + 0.001 || (v[1] <= 0 && at[1] - stand < KNEE && at[1] - stand <= Math.hypot(go[0], go[2]) * 2 + 0.001);      // down a slope the feet stay on it
        if (on && held.up) { at[1] = Math.max(at[1], stand); v[1] = JUMP; } else if (on && v[1] <= 0) { at[1] = stand; v[1] = 0; }
        if (v[1] !== 0 || !on) { at[1] += v[1] * t - (GRAVITY * t * t) / 2; v[1] -= GRAVITY * t; if (at[1] <= stand) { at[1] = stand; v[1] = 0; } }
      }
    }
    if (Math.hypot(v[0], v[1], v[2]) < 1e-5) v.fill(0);      // what is left of the glide is a thousandth of a millimetre
    return { at, yaw: e.yaw, pitch: e.pitch, v, flying };
  }
  function rise(a, b, part) {
    const p = hold(part, 0, 1), s = p * p * (3 - 2 * p); let turn = (b.yaw - a.yaw) % (2 * Math.PI); if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI;
    return { at: a.at.map((x, i) => x + (b.at[i] - x) * s), yaw: a.yaw + turn * s, pitch: a.pitch + (b.pitch - a.pitch) * s, v: [0, 0, 0], flying: true };
  }
  const taps = (was, key, now) => (was && was.key === key && now - was.at < QUICK ? { state: null, twice: true } : { state: { key, at: now }, twice: false });
  // by the ground
  const drag = (e, was, now) => Object.assign({}, e, { at: [e.at[0] + was[0] - now[0], e.at[1], e.at[2] + was[2] - now[2]], v: [0, 0, 0] });
  function around(e, spot, turn, tilt) {
    const far = Math.hypot(...e.at.map((x, i) => x - spot[i])), yaw = e.yaw + turn, pitch = hold(e.pitch - tilt, -FLAT, -0.03), c = Math.cos(pitch);
    return Object.assign({}, e, { yaw, pitch, at: [spot[0] - Math.sin(yaw) * c * far, spot[1] - Math.sin(pitch) * far, spot[2] + Math.cos(yaw) * c * far], v: [0, 0, 0] });
  }
  const closer = (e, spot, by) => Object.assign({}, e, { at: e.at.map((x, i) => spot[i] + (x - spot[i]) * by), v: [0, 0, 0] });

  const api = { start, look, step, keep, rise, taps, drag, around, closer, NUMBERS: { FLY, FAST, LIFT, WALK, RUN, GRAVITY, JUMP, TALL, KNEE } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['free-flight'] = api; }
/* >>> gift-block stray-arg · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* stray-arg: the first thing on a command line that nobody asked for, or null when it's all accounted for. alone: the
   options that stand by themselves. withValue: the ones that take the next word. most: how many plain words it can use
   (a file's name, a message). A command that passes over what it doesn't know carries on without it and says all's
   well: a dozen of these Gifts did, handed a file they had no use for (29 December 2026).
   Joins: every-way-in, the Gift that finds this out. */
function strayArg(args, alone, withValue, most) {
  for (var i = 0, words = 0; i < args.length; i++) {
    var a = args[i];
    if (alone.indexOf(a) !== -1) continue;
    if (withValue.indexOf(a) !== -1) { if (++i >= args.length) return a + " with nothing after it"; continue; }
    if (/^--?[A-Za-z]/.test(a) || ++words > most) return a;
  }
  return null;
}
/* <<< gift-block stray-arg <<< */
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) { var stray = strayArg(process.argv.slice(2), ['--help', '-h', '--selftest'], [], 0); if (stray !== null) { process.stderr.write('free-flight: no use for ' + stray + '. --help says what it takes.\n'); process.exit(2); }
    const w = { floor: () => 0, box: [[-99, 0, -99], [99, 99, 99]] }; let e = start([0, 9, 0], 0, 0); for (let i = 0; i < 60; i++) e = step(e, {}, 1 / 60, w); const hovers = e.at[1] === 9; for (let i = 0; i < 300; i++) e = step(e, { down: true }, 1 / 60, w);
    const ok = hovers && !e.flying && Math.abs(e.at[1] - TALL) < 1e-9; console.log('free-flight selftest: ' + (ok ? 'ok, it hovers and it lands' : 'BROKEN')); process.exit(ok ? 0 : 1);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
