#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// a-drive-over-the-hill: a few heights off a map, and out come the ground, a driveway over it, what to dig and fill, and the size of pipe for the dip.
//
//   node a-drive-over-the-hill.js        with no-creases.js, smooth-ride.js and ditch-pipe.js in the same folder
//
// Change MAP, or how steep and how sharp you'll put up with, and run it again.
'use strict';
const NoCreases = require('./no-creases.js'), SmoothRide = require('./smooth-ride.js'), DitchPipe = require('./ditch-pipe.js');

const MAP = [44, 41, 33, 36, 27, 13, 6, 8, 21, 30, 27, 33, 35];      // feet above the brook, every hundred feet along
const STEP = 10, STEEP = 0.10, SHARP = 0.02;                        // a height every ten feet; no steeper than 10 in 100, changing by no more than 2 in 100 from one height to the next
const TOWN = { none_under: 0.5, least: 15, inches: 12, sold: [12, 15, 18, 24, 30, 36] }, ACRES = { above: 3, below: 2 };      // a common rule. Yours has its own, so ask

// the ground: smooth, though the map only has a height every hundred feet
const at = (i) => MAP[Math.max(0, Math.min(MAP.length - 1, i))], apart = 100 / STEP, long = (MAP.length - 1) * apart + 1;
const ground = Array.from({ length: long }, (_, k) => NoCreases.height((i) => at(i), apart, k, 0));

// the drive: as near the ground as those two limits let it lie
const drive = SmoothRide.ride(ground, { bend: SHARP * STEP, climb: STEEP * STEP });

// the pipe: what comes down the ditch from both sides to the lowest place
const low = drive.line.indexOf(Math.min(...drive.line)), acres = DitchPipe.comes(drive.line, [ACRES.above, ACRES.below], 0.5), size = DitchPipe.pipe(TOWN, acres[low]);

const steps = (v) => v.slice(1).map((x, i) => x - v[i]), worst = (v) => Math.max(...v.map(Math.abs)), feet = (x) => x.toFixed(1), in100 = (v) => (100 * worst(steps(v)) / STEP).toFixed(1);
console.log('along    ground   drive');
for (let k = 0; k < long; k += apart) console.log(String(k * STEP).padStart(5) + ' ft' + feet(ground[k]).padStart(8) + feet(drive.line[k]).padStart(8) + '   ' + ' '.repeat(Math.round(drive.line[k])) + '*');
console.log('\nsteepest:      ' + in100(ground) + ' in 100 on the ground, ' + in100(drive.line) + ' on the drive');
console.log('deepest cut:   ' + feet(drive.cut) + ' ft');
console.log('highest fill:  ' + feet(drive.fill) + ' ft');
console.log('the dip:       ' + low * STEP + ' ft along, and ' + acres[low] + ' acres drain to it');
console.log('the pipe:      ' + size + ' inches across');
if (in100(drive.line) > 100 * STEEP + 0.05) throw new Error('the drive is steeper than it was asked to be');
