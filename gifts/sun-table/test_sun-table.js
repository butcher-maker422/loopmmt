#!/usr/bin/env node
/* test_sun-table.js — the battery for the sun-table gift. stdlib only (node:assert).
   Every expectation below is written BY HAND from physics, a published almanac, or the gift's declared contract,
   never by asking the gift. The byte-for-byte check against an independent implementation lives in the Plumb
   (plumb/sun_oracle.py, conform_sun-table.cjs); this battery is the hand-written half.
   Run: node test_sun-table.js   (from the Gift's directory; exit 0 all pass · 1 a failure)
   One test by name: node --test --test-name-pattern='^<name>$' test_sun-table.js */
"use strict";
var assert = require("node:assert");
var path = require("node:path");
var fs = require("node:fs");
var os = require("node:os");
var child = require("node:child_process");
// SUN_TABLE_UNDER_TEST: the known-bad seam. An Outside Read's code proof plants one fault in a copy and points here.
var GIFT = process.env.SUN_TABLE_UNDER_TEST || path.join(__dirname, "sun-table.js");
var S = require(GIFT);

// Two ways to run, one set of tests. Plain `node test_sun-table.js` counts and exits (the kill sheet's way). Under
// `node --test` each test registers with node:test, so one test can be run by name (an Outside Read's code proof).
var NT = process.env.NODE_TEST_CONTEXT ? require("node:test") : null;
var passed = 0, failed = 0;
function test(name, fn) {
  if (NT) { NT.test(name, fn); return; }
  try { fn(); passed++; } catch (e) { failed++; process.stdout.write("FAIL " + name + "\n  " + e.message + "\n"); }
}
function table(lat, grain) { var b = S.build({ lat: lat, grain: grain }); assert.ok(b.ok, b.reason); return b.table; }
function day(t, d) { return t.days[d - 1]; }
function maxAlt(x) { return Math.max.apply(null, x.rows.map(function (r) { return r[0]; })); }
function bearingGap(a, b) { var g = Math.abs(a - b) % 36000; return Math.min(g, 36000 - g); }

var PORTLAND = 4366;                   // Portland, Maine: 43.66 N
var P = table(PORTLAND, 10), P1 = table(PORTLAND, 1);

// ---- 1. the quantizer, by hand ----------------------------------------------------------------------------------
test("q is floor(x + 0.5): halves go up, negatives too", function () {
  assert.deepStrictEqual([S.q(2.5), S.q(-2.5), S.q(-0.5), S.q(0.49), S.q(-2.51), S.q(7)], [3, -2, 0, 0, -3, 7]);
  // Outside Read the-plat-sun-table/2, finding 4: the largest double below 0.5 adds to exactly 1.0 in IEEE double, so the
  // written expression gives 1 where Math.round gives 0 (D4).
  assert.strictEqual(S.q(0.49999999999999994), 1);
});

// ---- 2. a published almanac (sunrise-sunset.org and sunrisesunset.io, Portland ME, 2026) --------------------------
// Published day lengths: 15h26m-15h30m at the June solstice, 8h56m-8h59m at the December one, 14h29m-14h32m on
// Aug 3. NOAA's short series on a year-free day count is good to a few minutes; the band is the spread +-4 min.
test("Portland's June solstice is 15h22m-15h34m long", function () {
  var x = day(P, 172); assert.ok(x.dayLength >= 922 && x.dayLength <= 934, x.dayLength);
});
test("Portland's December solstice is 8h52m-9h03m long", function () {
  var x = day(P, 355); assert.ok(x.dayLength >= 532 && x.dayLength <= 543, x.dayLength);
});
test("Portland on Aug 3 is 14h25m-14h36m long", function () {
  var x = day(P, 215); assert.ok(x.dayLength >= 865 && x.dayLength <= 876, x.dayLength);
});

// ---- 3. physics, by hand ----------------------------------------------------------------------------------------
test("the noon sun at Portland stands 90 - 43.66 +- 23.44 deg at the solstices (within 0.15 deg)", function () {
  assert.ok(Math.abs(maxAlt(day(P1, 172)) - 6978) <= 15, maxAlt(day(P1, 172)));   // 69.78
  assert.ok(Math.abs(maxAlt(day(P1, 355)) - 2290) <= 15, maxAlt(day(P1, 355)));   // 22.90
});
test("an equinox day is a little over 12 hours: refraction and the disc add minutes, never take them", function () {
  [79, 266].forEach(function (d) { var x = day(P, d); assert.ok(x.dayLength > 720 && x.dayLength < 735, d + ":" + x.dayLength); });
  [1, 80, 172, 266, 355].forEach(function (d) {
    var x = table(0, 60).days[d - 1]; assert.ok(x.dayLength > 720 && x.dayLength < 735, "equator " + d + ":" + x.dayLength);
  });
});
test("in Maine the sun bears due north at solar midnight and due south at solar noon (within 1 deg)", function () {
  var x = day(P1, 100), noonSlot = 0, midSlot = 0;
  x.rows.forEach(function (r, i) { if (r[0] > x.rows[noonSlot][0]) noonSlot = i; if (r[0] < x.rows[midSlot][0]) midSlot = i; });
  assert.ok(bearingGap(x.rows[noonSlot][1], 18000) <= 100, x.rows[noonSlot][1]);
  assert.ok(bearingGap(x.rows[midSlot][1], 0) <= 100, x.rows[midSlot][1]);
});
test("the morning sun is east of the meridian and the evening sun west (Portland, day 100)", function () {
  var x = day(P, 100);
  assert.ok(x.rows[48][1] > 0 && x.rows[48][1] < 18000, "8:00 bears east: " + x.rows[48][1]);
  assert.ok(x.rows[96][1] > 18000 && x.rows[96][1] < 36000, "16:00 bears west: " + x.rows[96][1]);
});
test("in Sydney (33.86 S) the noon sun bears north", function () {
  var x = table(-3386, 1).days[171], noon = 0;
  x.rows.forEach(function (r, i) { if (r[0] > x.rows[noon][0]) noon = i; });
  assert.ok(bearingGap(x.rows[noon][1], 0) <= 100, x.rows[noon][1]);
});
test("70 N: midnight sun at the June solstice, polar night at the December one; never at the equator", function () {
  var t = table(7000, 60);
  assert.deepStrictEqual([day(t, 172).polar, day(t, 172).dayLength, day(t, 172).sunrise, day(t, 172).sunset], ["day", 1440, null, null]);
  assert.deepStrictEqual([day(t, 355).polar, day(t, 355).dayLength, day(t, 355).sunrise, day(t, 355).sunset], ["night", 0, null, null]);
  assert.ok(day(t, 172).rows.every(function (r) { return r[0] > 0; }), "the midnight sun stays up");
  assert.ok(table(0, 60).days.every(function (x) { return x.polar === null; }));
});
test("solar noon wanders with the equation of time: sunrise + sunset straddle 720 by up to ~16 min each way", function () {
  var mids = P.days.map(function (x) { return (x.sunrise + x.sunset) / 2; });
  var lo = Math.min.apply(null, mids), hi = Math.max.apply(null, mids);
  assert.ok(lo >= 702 && lo <= 712 && hi >= 727 && hi <= 737, lo + ".." + hi);   // noon ~706 (Nov) .. ~734 (Feb)
});

// ---- 4. the contract's shape, by hand ---------------------------------------------------------------------------
test("a table holds 365 days of 1440/grain rows, each two integers in range", function () {
  [[1, 1440], [10, 144], [15, 96], [60, 24], [1440, 1]].forEach(function (g) {
    var t = table(PORTLAND, g[0]);
    assert.strictEqual(t.days.length, 365);
    assert.ok(t.days.every(function (x) { return x.rows.length === g[1]; }), "grain " + g[0]);
  });
  assert.ok(P.days.every(function (x) {
    return x.rows.every(function (r) { return r[0] >= -9000 && r[0] <= 9000 && r[1] >= 0 && r[1] < 36000; });
  }));
});
test("day length is the runs' sum on every day, and sunset - sunrise only on a one-run day with both events", function () {
  assert.ok(P.days.every(function (x) { return x.dayLength === x.sunset - x.sunrise && x.light.length === 1; }));
  [-7011, 8900, 7000].forEach(function (lat) {
    assert.ok(table(lat, 60).days.every(function (x) {
      return x.dayLength === x.light.reduce(function (s, r) { return s + r[1] - r[0]; }, 0);
    }), "lat " + lat);
  });
  // Outside Read the-plat-sun-table/3, finding 4: a one-run day can lack an event. 70.11 S, day 322: the sun rises at 12
  // and is still up at the day's end, so sunset is null and sunset - sunrise is no day length; the runs' sum is.
  var y = day(table(-7011, 1), 322);
  assert.deepStrictEqual([y.light, y.sunrise, y.sunset, y.dayLength], [[[12, 1440]], 12, null, 1428]);
});
test("lookup: the slot at or before the minute, lit on [sunrise, sunset)", function () {
  var x = day(P, 172);
  var r = S.lookup(P, 172, 725);
  assert.deepStrictEqual(r, { ok: true, alt: x.rows[72][0], az: x.rows[72][1], lit: true });
  assert.strictEqual(S.lookup(P, 172, x.sunrise).lit, true);
  assert.strictEqual(S.lookup(P, 172, x.sunrise - 1).lit, false);
  assert.strictEqual(S.lookup(P, 172, x.sunset).lit, false);
  assert.strictEqual(S.lookup(P, 172, x.sunset - 1).lit, true);
  assert.strictEqual(S.lookup(table(7000, 60), 172, 0).lit, true);
  assert.strictEqual(S.lookup(table(7000, 60), 355, 720).lit, false);
});
// Outside Read the-plat-sun-table/1, finding 1 (the wrapped sunrise) and the-plat-sun-table/2, finding 1 (the light
// disagreed with the height): one time model, and time runs straight. Near a polar edge a day can open with yesterday's
// midnight sun, set, and rise again, so its light is two runs. Every minute counted by light is a minute lit.
test("light runs straight on the day's own clock and every lit minute counts toward dayLength", function () {
  // 70.11 S, day 26 (late January): yesterday's midnight sun is still up at minute 0, sets at 4, rises at 22.
  var t = table(-7011, 1), x = day(t, 26);
  assert.strictEqual(x.light.length, 2, JSON.stringify(x.light));
  assert.strictEqual(x.light[0][0], 0, "the day opens lit: the sun set yesterday after midnight");
  assert.ok(x.light[1][0] > x.light[0][1] && x.light[1][1] < 1440, "a dark gap, then a day that sets before 1440");
  assert.strictEqual(x.sunrise, x.light[1][0], "the one rise inside the day");
  assert.strictEqual(x.sunset, x.light[1][1], "the last set inside the day");
  assert.strictEqual(S.lookup(t, 26, x.light[0][1]).lit, false);
  assert.strictEqual(S.lookup(t, 26, x.light[0][1] - 1).lit, true);
  // 89 N, day 266 (the reviewer's case): v1 called it polar day; the sun sets before midnight, so this day has a sunset
  // and no sunrise, and minute 1430 is dark.
  var u = table(8900, 1), y = day(u, 266);
  assert.deepStrictEqual([y.polar, y.sunrise, y.light.length, y.light[0][0]], [null, null, 1, 0]);
  assert.ok(y.sunset < 1430, y.sunset);
  assert.strictEqual(S.lookup(u, 266, 1430).lit, false);
  [[t, 26], [t, 322], [u, 266], [table(-8831, 1), 78], [P1, 172], [P1, 355]].forEach(function (c) {
    var n = 0, dd = day(c[0], c[1]); for (var m = 0; m < 1440; m++) if (S.lookup(c[0], c[1], m).lit) n++;
    assert.strictEqual(n, dd.dayLength, "lit minutes = dayLength on day " + c[1]);
    assert.strictEqual(dd.light.reduce(function (s, r) { return s + r[1] - r[0]; }, 0), dd.dayLength, "runs sum");
  });
});
// Outside Read the-plat-sun-table/2, finding 1: the light never disagrees with the height. At grain 1 the stored row
// is the sun at that very minute, and up means the centre at or above -0.833 deg, which is -83.3 centidegrees: a lit
// minute's stored altitude is never below -83 and a dark minute's never above it (both round to -83 at the line).
test("the light agrees with the height at every minute, polar edges included", function () {
  [[8900, [265, 266, 267, 80, 81]], [-8831, [77, 78, 79]], [-7011, [25, 26, 27, 321, 322]], [6656, [172, 355]],
   [4366, [1, 172, 355]], [-8900, [80, 266]]].forEach(function (c) {
    var t = table(c[0], 1);
    c[1].forEach(function (d) {
      for (var m = 0; m < 1440; m++) {
        var r = S.lookup(t, d, m);
        if (r.lit) assert.ok(r.alt >= -83, c[0] + "/" + d + "/" + m + " lit at " + r.alt);
        else assert.ok(r.alt <= -83, c[0] + "/" + d + "/" + m + " dark at " + r.alt);
      }
      var x = day(t, d);
      if (x.polar === "day") assert.ok(x.rows.every(function (rw) { return rw[0] >= -83; }), "a polar day never dips");
      if (x.polar === "night") assert.ok(x.rows.every(function (rw) { return rw[0] <= -83; }), "a polar night never peeps");
    });
  });
});
// Outside Read the-plat-sun-table/3, finding 1: a rain window read off the edges ([sunset, next sunrise)) misses real
// darkness. 70.11 S, day 26 is dark at 4-21 and from 1414 to the day's end, but sunrise is 22 and sunset 1414. The dark is
// the complement of light on the same straight clock; a night that crosses midnight is the day's last dark run
// followed by the next day's first, and nothing else.
test("dark is the complement of light, every minute lit or dark and never both, midnight included", function () {
  var t = table(-7011, 1);
  assert.deepStrictEqual(S.dark(t, 26), { ok: true, dark: [[4, 22], [1414, 1440]] });
  assert.deepStrictEqual(S.dark(t, 322), { ok: true, dark: [[0, 12]] });
  var x = day(P, 172);
  assert.deepStrictEqual(S.dark(P, 172).dark, [[0, x.sunrise], [x.sunset, 1440]]);
  assert.deepStrictEqual(S.dark(table(7000, 60), 172).dark, [], "polar day: no dark");
  assert.deepStrictEqual(S.dark(table(7000, 60), 355).dark, [[0, 1440]], "polar night: all dark");
  [[t, 26], [t, 322], [P1, 1], [P1, 172], [table(8900, 1), 266]].forEach(function (c) {
    var dk = S.dark(c[0], c[1]).dark;
    for (var m = 0; m < 1440; m++) {
      var inDark = dk.some(function (r) { return r[0] <= m && m < r[1]; });
      assert.strictEqual(inDark, !S.lookup(c[0], c[1], m).lit, "day " + c[1] + " minute " + m);
    }
  });
  // midnight: Portland's night of day 172 is its last dark run and day 173's first, meeting at the day boundary
  var a = S.dark(P1, 172).dark, b = S.dark(P1, 173).dark;
  assert.deepStrictEqual([a[a.length - 1][1], b[0][0]], [1440, 0]);
  assert.strictEqual(S.dark(null, 1).reason, "table-not-object");
  assert.strictEqual(S.dark(P, 366).reason, "day-out-of-range");
});
test("photoperiod returns the day's integers", function () {
  var x = day(P, 1);
  assert.deepStrictEqual(S.photoperiod(P, 1), { ok: true, sunrise: x.sunrise, sunset: x.sunset, dayLength: x.dayLength,
    polar: null, light: [[x.sunrise, x.sunset]] });
});
test("split: a declared window centred on 720", function () {
  assert.deepStrictEqual(S.split(720), { ok: true, sunrise: 360, sunset: 1080, dayLength: 720 });
  assert.deepStrictEqual(S.split(0), { ok: true, sunrise: 720, sunset: 720, dayLength: 0 });
  assert.deepStrictEqual(S.split(1440), { ok: true, sunrise: 0, sunset: 1440, dayLength: 1440 });
  assert.deepStrictEqual(S.split(1439), { ok: true, sunrise: 1, sunset: 1440, dayLength: 1439 });
});

// ---- 5. refusals, each by name, nothing coerced -----------------------------------------------------------------
test("inputs are refused by name", function () {
  var cases = [
    [null, "inputs-not-object"], [[], "inputs-not-object"], [4366, "inputs-not-object"],
    [{}, "lat-not-int"], [{ lat: 43.66 }, "lat-not-int"], [{ lat: "4366" }, "lat-not-int"], [{ lat: NaN }, "lat-not-int"],
    [{ lat: Infinity }, "lat-not-int"], [{ lat: 8901 }, "lat-beyond-limit"], [{ lat: -9000 }, "lat-beyond-limit"],
    [{ lat: 0, grain: 7 }, "grain-not-divisor-of-1440"], [{ lat: 0, grain: 0 }, "grain-not-int-in-range"],
    [{ lat: 0, grain: 1441 }, "grain-not-int-in-range"], [{ lat: 0, grain: "10" }, "grain-not-int-in-range"],
    [{ lat: 0, grain: 2.5 }, "grain-not-int-in-range"],
    [{ lat: 0, band: [1] }, "band-not-int-pair"], [{ lat: 0, band: "0:1" }, "band-not-int-pair"],
    [{ lat: 0, band: [10, -10] }, "band-malformed"], [{ lat: 0, band: [-9000, 0] }, "band-malformed"],
    [{ lat: 4100, band: [4300, 4750] }, "lat-out-of-band"]];
  cases.forEach(function (c) { assert.deepStrictEqual(S.build(c[0]), { ok: false, reason: c[1] }, JSON.stringify(c[0])); });
  assert.ok(S.build({ lat: 4366, band: [4300, 4750] }).ok);
  assert.ok(S.build({ lat: 4300, band: [4300, 4750] }).ok && S.build({ lat: 4750, band: [4300, 4750] }).ok);
});
test("lookup and photoperiod refuse a day or minute out of range", function () {
  [[0, 0], [366, 0], [1.5, 0]].forEach(function (a) { assert.strictEqual(S.lookup(P, a[0], a[1]).reason, "day-out-of-range"); });
  [[1, -1], [1, 1440], [1, 0.5]].forEach(function (a) { assert.strictEqual(S.lookup(P, a[0], a[1]).reason, "minute-out-of-range"); });
  assert.strictEqual(S.photoperiod(P, 366).reason, "day-out-of-range");
  [-1, 1441, 1.5, "720"].forEach(function (v) { assert.strictEqual(S.split(v).reason, "split-not-int-in-range"); });
});
// Outside Read the-plat-sun-table/1, finding 3: the readers refuse a table they cannot read, by name, in O(1).
test("lookup and photoperiod refuse a malformed table by name instead of throwing", function () {
  [null, undefined, 7, [], "t"].forEach(function (t) {
    assert.deepStrictEqual(S.lookup(t, 1, 0), { ok: false, reason: "table-not-object" });
    assert.deepStrictEqual(S.photoperiod(t, 1), { ok: false, reason: "table-not-object" });
  });
  assert.strictEqual(S.lookup({ grain: 10 }, 1, 0).reason, "table-days");
  assert.strictEqual(S.photoperiod({ grain: 10, days: [] }, 1).reason, "table-days");
  function bad(mut, reason) {
    var t = JSON.parse(S.canonical(P)); mut(t);
    assert.strictEqual(S.lookup(t, 4, 0).reason, reason, reason);
  }
  bad(function (t) { t.grain = 7; }, "table-grain");
  bad(function (t) { t.days[3] = null; }, "table-days");
  bad(function (t) { t.days[3].rows = {}; }, "table-rows");
  bad(function (t) { t.days[3].rows[0] = null; }, "table-rows");
  bad(function (t) { t.days[3].sunrise = "6"; }, "table-daylight");
  assert.strictEqual(S.photoperiod({ grain: 10, days: new Array(365).fill(null) }, 4).reason, "table-days");
});
// Outside Read the-plat-sun-table/2, finding 2: the readers check the one day and the one cell they read, with the same
// predicates checkTable runs on every day and cell, so a corrupt record is refused, never returned as ok.
test("the readers refuse a corrupt day record or cell with checkTable's own predicates", function () {
  var Q = table(0, 10);
  function corrupt(mut) { var t = JSON.parse(S.canonical(Q)); mut(t); return t; }
  var a = corrupt(function (t) { t.days[0] = { d: 1 }; });                         // the reviewer's empty day record
  assert.deepStrictEqual(S.photoperiod(a, 1), { ok: false, reason: "table-daylight" });
  assert.deepStrictEqual(S.lookup(a, 1, 0), { ok: false, reason: "table-daylight" });
  var b = corrupt(function (t) { t.days[0].rows[0] = ["bad", null]; });          // the reviewer's bad cell
  assert.deepStrictEqual(S.lookup(b, 1, 0), { ok: false, reason: "table-cell" });
  assert.deepStrictEqual(S.lookup(corrupt(function (t) { t.days[0].rows[0] = [0, -1]; }), 1, 0), { ok: false, reason: "table-cell" });
  var c = corrupt(function (t) { t.days[0].dayLength = 1e9; });                  // the reviewer's billion-minute day
  assert.deepStrictEqual(S.photoperiod(c, 1), { ok: false, reason: "table-daylight" });
  assert.deepStrictEqual(S.lookup(c, 1, 0), { ok: false, reason: "table-daylight" });
  var e = corrupt(function (t) { t.days[0].light = [[0, 1e9]]; t.days[0].dayLength = 1e9; t.days[0].sunset = null; t.days[0].sunrise = null; });
  assert.deepStrictEqual(S.photoperiod(e, 1), { ok: false, reason: "table-daylight" }, "a consistent but unbounded run");
  [[1, 0], [1, 720]].forEach(function (a2) { assert.strictEqual(S.lookup(Q, a2[0], a2[1]).ok, true); });
});
// Outside Read the-plat-sun-table/3, finding 2: checkTable refused a table whose days were swapped, but the readers
// returned summer for winter, and passed a wrong version or year. The readers now check, in O(1), the header, that the
// record is the day asked for, and that the day holds the rows its grain promises.
test("the readers refuse a misplaced day, a wrong version or year, and a short day, as checkTable does", function () {
  function corrupt(mut) { var t = JSON.parse(S.canonical(P)); mut(t); return t; }
  var sw = corrupt(function (t) { var a = t.days[0]; t.days[0] = t.days[171]; t.days[171] = a; });
  assert.strictEqual(S.checkTable(sw).reason, "table-day-order");
  [S.lookup(sw, 1, 720), S.photoperiod(sw, 1), S.dark(sw, 1), S.lookup(sw, 172, 720)].forEach(function (r) {
    assert.deepStrictEqual(r, { ok: false, reason: "table-day-order" });
  });
  var v = corrupt(function (t) { t.v = 99; });
  assert.deepStrictEqual([S.lookup(v, 1, 0).reason, S.photoperiod(v, 1).reason], ["table-version", "table-version"]);
  var yr = corrupt(function (t) { t.yearDays = 400; });
  assert.deepStrictEqual([S.lookup(yr, 1, 0).reason, S.photoperiod(yr, 1).reason], ["table-days", "table-days"]);
  var short = corrupt(function (t) { t.days[0].rows.pop(); });
  assert.strictEqual(S.lookup(short, 1, 0).reason, "table-rows");
});
// Outside Read the-plat-sun-table/3, finding 3: two runs that touch are one run told twice. With consistent summary
// fields they must still be refused, by checkTable and by both readers (kill-sheet ST28: the gap test made strict).
test("two light runs that touch are refused, with consistent summary fields", function () {
  var t = JSON.parse(S.canonical(P)), x = t.days[0];
  x.light = [[100, 200], [200, 300]]; x.sunrise = 100; x.sunset = 300; x.dayLength = 200; x.polar = null;
  assert.strictEqual(S.checkTable(t).reason, "table-daylight");
  assert.deepStrictEqual(S.photoperiod(t, 1), { ok: false, reason: "table-daylight" });
  assert.deepStrictEqual(S.lookup(t, 1, 0), { ok: false, reason: "table-daylight" });
});
// Outside Read the-plat-sun-table/1, finding 5: a band's ends sit inside the latitude limit, as B3.1 now says.
test("a band's ends must lie within -8900..8900", function () {
  assert.strictEqual(S.build({ lat: 0, band: [-9000, 9000] }).reason, "band-malformed");
  assert.strictEqual(S.build({ lat: 0, band: [-8900, 8901] }).reason, "band-malformed");
  assert.ok(S.build({ lat: 0, band: [-8900, 8900], grain: 1440 }).ok);
});
test("a corrupted table is refused by checkTable, by name", function () {
  function bad(mut, reason) { var t = JSON.parse(S.canonical(P)); mut(t); assert.strictEqual(S.checkTable(t).reason, reason); }
  bad(function (t) { t.v = 1; }, "table-version");                                 // a v1 pin (circular light)
  bad(function (t) { t.days.pop(); }, "table-days");
  bad(function (t) { t.days[3].d = 5; }, "table-day-order");
  bad(function (t) { t.days[3].rows.pop(); }, "table-rows");
  bad(function (t) { t.days[3].rows[2][0] = 1.5; }, "table-cell");
  bad(function (t) { t.days[3].rows[2][1] = 36000; }, "table-cell");
  bad(function (t) { t.days[3].rows[2][0] = 9001; }, "table-cell");
  bad(function (t) { t.days[3].dayLength += 1; }, "table-daylight");
  bad(function (t) { t.days[3].polar = "day"; }, "table-daylight");
  bad(function (t) { t.grain = 7; }, "table-grain-not-divisor-of-1440");
  // Outside Read the-plat-sun-table/1, finding 2: daylight fields are bounded, finite integers.
  bad(function (t) { t.days[3].sunrise = -1e308; t.days[3].sunset = 1e308; t.days[3].dayLength = 1e309; }, "table-daylight");
  bad(function (t) { t.days[3].sunrise = -1e300; t.days[3].sunset = 1e300; t.days[3].dayLength = 2e300; }, "table-daylight");
  bad(function (t) { var s = t.days[3].sunrise; t.days[3].sunrise = t.days[3].sunset; t.days[3].sunset = s;
    t.days[3].dayLength = s - t.days[3].sunrise; }, "table-daylight");                          // a negative day
  bad(function (t) { t.days[3].sunrise = -720; t.days[3].sunset = 722; t.days[3].dayLength = 1442; }, "table-daylight");
  bad(function (t) { t.days[3].sunrise = -800; t.days[3].sunset = 200; t.days[3].dayLength = 1000; }, "table-daylight");
  bad(function (t) { t.days[3].sunrise = 1500; t.days[3].sunset = 2200; t.days[3].dayLength = 700; }, "table-daylight");
  // Outside Read the-plat-sun-table/2, finding 4: a bearing of -1 is out of range (the negative-bearing guard).
  bad(function (t) { t.days[3].rows[2][1] = -1; }, "table-cell");
  // v2's light runs: in range, in order, at most two, and the fields are what the runs say.
  bad(function (t) { t.days[3].light = "x"; }, "table-daylight");
  bad(function (t) { t.days[3].light[0][0] = -5; }, "table-daylight");
  bad(function (t) { t.days[3].light[0][1] = 1441; }, "table-daylight");
  bad(function (t) { t.days[3].light = [[0, 1e9]]; t.days[3].dayLength = 1e9;      // unbounded, and every field
    t.days[3].sunrise = null; t.days[3].sunset = null; }, "table-daylight");        // agrees with it: the bound alone
  bad(function (t) { var r = t.days[3].light[0]; t.days[3].light = [[r[0], 500], [400, r[1]]]; }, "table-daylight");
  bad(function (t) { t.days[3].light = [[0, 10], [20, 30], [40, 50]]; t.days[3].dayLength = 30;
    t.days[3].sunrise = 20; t.days[3].sunset = 50; }, "table-daylight");
  bad(function (t) { t.days[3].light[0][0] += 1; }, "table-daylight");             // runs and fields disagree
  bad(function (t) { t.days[3].light = [[600, 700], [100, 200]]; t.days[3].dayLength = 200;   // out of order, and every
    t.days[3].sunrise = 600; t.days[3].sunset = 200; }, "table-daylight");                   // field agrees with it
  assert.strictEqual(S.checkTable(null).reason, "table-not-object");
  assert.deepStrictEqual(S.checkTable(P), { ok: true });
});

// ---- 6. determinism and the drift witness -----------------------------------------------------------------------
test("two builds are byte-identical, and canonical survives a parse", function () {
  var a = S.canonical(table(PORTLAND, 10)), b = S.canonical(table(PORTLAND, 10));
  assert.strictEqual(a, b);
  assert.strictEqual(S.canonical(JSON.parse(a)), a);
});
test("check: a faithful pin has no drift; a moved cell is named", function () {
  assert.deepStrictEqual(S.check(P), { ok: true, drift: [] });
  // A pin whose sunrise moved a minute, written consistently (its run, its sunrise and its length all moved): check
  // names the three fields; a moved cell is named by its slot.
  var t = JSON.parse(S.canonical(P)); t.days[99].rows[50][0] += 1;
  t.days[9].light[0][0] -= 1; t.days[9].sunrise -= 1; t.days[9].dayLength += 1;
  var c = S.check(t);
  assert.deepStrictEqual(c.drift.map(function (x) { return [x.d, x.field]; }),
    [[10, "sunrise"], [10, "dayLength"], [10, "light"], [100, "alt@50"]]);
});
// Outside Read the-plat-sun-table/1, finding 4: check refuses what checkTable refuses, and names a polar change.
test("check refuses an untrusted pin by name and names every field of a polar change", function () {
  var t = JSON.parse(S.canonical(P)); t.v = 1;
  assert.deepStrictEqual(S.check(t), { ok: false, reason: "table-version" });
  var n = JSON.parse(S.canonical(P)); n.days[3].rows.pop();
  assert.deepStrictEqual(S.check(n), { ok: false, reason: "table-rows" });
  var a = JSON.parse(S.canonical(table(7000, 60)));            // day 172 is polar day; pin it as a (valid) polar night
  a.days[171].polar = "night"; a.days[171].dayLength = 0; a.days[171].light = [];
  assert.deepStrictEqual(S.check(a).drift.map(function (x) { return [x.d, x.field, x.pinned, x.here]; }),
    [[172, "dayLength", 0, 1440], [172, "polar", "night", "day"], [172, "light", [], [[0, 1440]]]]);
});

// ---- 7. the CLI and its exits -----------------------------------------------------------------------------------
function run(args) { return child.spawnSync(process.execPath, [GIFT].concat(args), { encoding: "utf8" }); }
test("the CLI: help, table, reading, split, refusals and the check", function () {
  var h = run(["--help"]); assert.strictEqual(h.status, 0); assert.ok(h.stdout.indexOf(S.EDGE) >= 0);
  assert.strictEqual(run([]).status, 2);
  assert.strictEqual(run(["--lat", "43.66"]).status, 2);
  assert.strictEqual(run(["--bogus"]).status, 2);
  var r = run(["--lat", "9000"]); assert.strictEqual(r.status, 3); assert.ok(/lat-beyond-limit/.test(r.stderr));
  var t = run(["--lat", String(PORTLAND)]); assert.strictEqual(t.status, 0); assert.strictEqual(t.stdout, S.canonical(P) + "\n");
  var a = run(["--lat", String(PORTLAND), "--at", "172:725"]); assert.strictEqual(a.status, 0);
  assert.deepStrictEqual(JSON.parse(a.stdout).alt, day(P, 172).rows[72][0]);
  assert.strictEqual(run(["--split", "720"]).stdout, '{"ok":true,"sunrise":360,"sunset":1080,"dayLength":720}\n');
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), "sun-")), f = path.join(dir, "t.json");
  fs.writeFileSync(f, S.canonical(P));
  assert.strictEqual(run(["--check", f]).status, 0);
  var moved = JSON.parse(S.canonical(P)); moved.days[0].rows[0][1] += 1; fs.writeFileSync(f, JSON.stringify(moved));
  var d = run(["--check", f]); assert.strictEqual(d.status, 3); assert.ok(/DRIFT 1/.test(d.stdout));
  fs.writeFileSync(f, "{not json"); assert.strictEqual(run(["--check", f]).status, 3);
});

if (!NT) {
  process.stdout.write("sun-table battery: " + passed + " passed, " + failed + " failed\n");
  process.exit(failed ? 1 : 0);
}
