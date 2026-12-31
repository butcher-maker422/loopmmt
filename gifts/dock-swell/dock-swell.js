#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// dock-swell — small things that grow as the pointer comes near, and shrink when it leaves, the way icons do on a Mac's Dock. Give it where the things are and where the pointer is. It says which one he's on
// and how big each should be drawn right now. For a map with true-size buildings, a row of icons, a wall of thumbnails, a crowded chart: anything that has to be small to be honest and big to be read.
//
//   node dock-swell.js at CASE.json   CASE {"things": [[x, y, rest], ...], "pointer": [x, y] or null, "held": a place in the list or null, "near", "full", "side"}
//
// rest is a thing's size when nobody's near, over 0 and up to 1, where 1 is its full size. Inside `full` of the pointer a thing has all of its size. Past `near` it has none of the extra. `side` is the most of the extra a neighbor may take.
// dock-swell says how big, and never where: it does NOT draw, move neighbors out of the way, or know what a thing looks like, so big ones can cover each other.
//
// MIT License. No dependencies. No network, no clock, no file written. Only plus, minus, times, divide and square root, so the same case gives the same answer on every machine.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', MOST = 10000, FAR = 1e9;
const EDGE = 'dock-swell says how big, and never where: it does NOT draw, move neighbors out of the way, or know what a thing looks like, so big ones can cover each other.';
const HELP = 'dock-swell ' + VERSION + ' — small things that grow as the pointer comes near.\n\n  node dock-swell.js at CASE.json\n\nCASE   {"things": [[x, y, rest], ...], "pointer": [x, y] or null, "held": place or null, "near": n, "full": n, "side": 0 to 1}\nprints {"on": place or null, "part": [0 to 1, ...], "size": [rest to 1, ...]}\nexit   0 answered · 1 refused, with the law it broke on stderr · 2 bad usage\n\n' + EDGE + '\n';
const no = (law) => ({ ok: false, law });
const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;

// swell(far, full, near): how much of the extra a thing takes this far off. All of it inside full, none from near on, and smooth between, with no jump at either end
function swell(far, full, near) { if (far <= full) return 1; if (far >= near) return 0; const t = (near - far) / (near - full); return t * t * (3 - 2 * t); }

// sizes(case) -> {ok, on, part, size}. on: the thing the pointer's on, the nearest one inside `near` (the first, when two tie); with no pointer, the one held
function sizes(c) {
  if (c === null || typeof c !== 'object' || !Array.isArray(c.things)) return no('case');
  const { things, near, full } = c, side = c.side, p = c.pointer === undefined ? null : c.pointer, held = c.held === undefined ? null : c.held;
  if (things.length > MOST) return no('too-many');
  if (!num(near, 0, FAR) || !num(full, 0, FAR) || !(full < near)) return no('near-full');
  if (!num(side, 0, 1)) return no('side');
  if (p !== null && !(Array.isArray(p) && p.length === 2 && num(p[0], -FAR, FAR) && num(p[1], -FAR, FAR))) return no('pointer');
  if (held !== null && !(Number.isInteger(held) && held >= 0 && held < things.length)) return no('held');
  for (const t of things) if (!(Array.isArray(t) && t.length === 3 && num(t[0], -FAR, FAR) && num(t[1], -FAR, FAR) && num(t[2], 0, 1) && t[2] > 0)) return no('thing');
  const off = p === null ? null : things.map((t) => Math.sqrt((t[0] - p[0]) * (t[0] - p[0]) + (t[1] - p[1]) * (t[1] - p[1])));
  let on = p === null ? held : null;
  if (off) off.forEach((d, i) => { if (d < near && (on === null || d < off[on])) on = i; });
  const part = things.map((_, i) => i === on ? 1 : off ? side * swell(off[i], full, near) : 0);
  return { ok: true, on, part, size: part.map((q, i) => things[i][2] + (1 - things[i][2]) * q) };
}

// settle(part, want, share): one frame's step toward where a thing is headed. It covers a share of what's left, and lands exactly
function settle(part, want, share) { const gap = want - part; return Math.abs(gap) < 0.01 ? want : part + gap * share; }

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = sizes(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; }
  out(JSON.stringify({ on: got.on, part: got.part, size: got.size }) + '\n'); return 0;
}

const api = { VERSION, EDGE, swell, sizes, settle };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['dock-swell'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
