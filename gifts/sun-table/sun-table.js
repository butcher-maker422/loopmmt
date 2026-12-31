#!/usr/bin/env node
/* sun-table.js — a dependency-free gift that turns a latitude into a year of
   integer sunlight: where the sun stands at every slot of every day, when it
   rises and sets, and how long the day is.

   WHY THIS EXISTS. A world with a sun needs three things from it: how the light
   looks (the sun's height and bearing), when the day starts and ends, and how
   long it is (the photoperiod a tree or a rule reads). Hand-rolled, that is
   floating-point trig inside the simulation, and floats differ by an ulp
   between engines, so two machines replaying one world disagree about dusk.
   This gift does the trig once, outside the sim, and quantizes it into a table
   of integers the sim reads and never recomputes. The table is the truth; its
   bytes can be pinned; `check` re-derives it on whatever engine is running and
   names any cell that moved.

   THE METHOD (NOAA Global Monitoring Laboratory, "General Solar Position
   Calculations", gml.noaa.gov/grad/solcalc/solareqns.PDF):
     gamma  = 2*pi/365 * (day - 1 + (hour - 12)/24)                    (radians)
     eqtime = 229.18*(0.000075 + 0.001868cos g - 0.032077sin g
                      - 0.014615cos 2g - 0.040849sin 2g)                (minutes)
     decl   = 0.006918 - 0.399912cos g + 0.070257sin g - 0.006758cos 2g
              + 0.000907sin 2g - 0.002697cos 3g + 0.00148sin 3g         (radians)
     ha     = tst/4 - 180, tst = local mean minutes + eqtime            (degrees)
     cos(zenith) = sin(lat)sin(decl) + cos(lat)cos(decl)cos(ha)
     up: the sun's centre at or above zenith 90.833 deg (NOAA's allowance for
       refraction and the solar disc): cos(zenith) >= cos(90.833 deg)
   THE CLOCK is local mean solar time on the lot's own meridian (minute 0 is
   mean midnight there): no longitude, no time zone, no daylight saving. The
   sun crosses the meridian at 720 - eqtime, so noon wanders by up to ~16
   minutes through the year, as it does on a real lot's sundial.
   ONE TIME MODEL (v2): every reading uses gamma at its own minute. A slot's
   height and bearing are the sun at that minute; a minute is lit when the sun
   is up at that minute; the day's light is the up minutes, counted. So the
   light never disagrees with the height, polar edge included (v1 froze the
   day's declination at noon for sunrise and sunset; at 89 N on day 266 that
   lit 102 minutes with the sun below the horizon: Outside Read
   the-plat-sun-table/2, finding 1).
   Azimuth is measured clockwise from north by the atan2 form
     az = 180 + atan2(sin ha, cos ha * sin lat - tan decl * cos lat).

   THE INTEGERS. Latitude in, as integer centidegrees (Portland, Maine:
   4366). Out: altitude and azimuth in integer centidegrees, each value
   q(x) = floor(x + 0.5) of its float, written
   out as that double-precision expression so every language computes the same
   integer. Library rounding is not one function: Python's round goes half to
   even, C's round half away from zero (-2.5 to -3), and JavaScript's Math.round
   returns -0 on [-0.5, 0) and 0 for 0.49999999999999994, where the written
   expression gives 1 in any language that adds in IEEE double precision. A bearing lies in [0, 36000): one that rounds to 36000 is 0, so
   north has one name. A day's light is its up minutes as runs [start, end)
   on the day's own clock, at most two, and time runs straight: minute 1439 is
   followed by minute 0 of the NEXT day. Day length is the minutes up; sunrise
   is the minute the sun rises inside the day and sunset the minute it sets
   inside the day, each null when the day holds no such event (near a polar
   edge the sun can already be up at minute 0, or still up at 1440). A day the
   sun is never up is polar "night" (dayLength 0, no runs); a day it is up
   every minute is polar "day" (dayLength 1440, one run [0, 1440)).

   USAGE
     node sun-table.js --lat C [--grain M] [--band LO:HI]           # the table
     node sun-table.js --lat C [--grain M] --at DAY:MINUTE          # one reading
     node sun-table.js --split DAYMINUTES                            # a 12/12-style window
     node sun-table.js --check FILE                                  # re-derive a pinned table
     node sun-table.js --help

   Released under MIT. Its edge, printed in the README and --help: this
   computes the sun's height, bearing, rising, setting and day length for a
   latitude and a 365-day year on the lot's mean solar clock and quantizes them
   to integers; it does NOT know a longitude, a time zone or a leap year, does
   NOT model weather, cloud, terrain shading or twilight colour, does NOT map a
   game calendar onto days of the year (the tenant does), and does NOT draw.
*/
"use strict";
(() => {      // walled off, so two Gifts on one page don't meet

var EDGE = "sun-table computes the sun's height, bearing, rising, setting and day length for a latitude and a " +
  "365-day year on the lot's mean solar clock and quantizes them to integers; it does NOT know a longitude, a time " +
  "zone or a leap year, does NOT model weather, cloud, terrain shading or twilight colour, does NOT map a game " +
  "calendar onto days of the year (the tenant does), and does NOT draw.";

var VERSION = 2;               // v2 (D9): daylight from the same time model as the slots; a v1 pin is refused by name
var YEAR_DAYS = 365;
var DAY_MINUTES = 1440;
var LAT_LIMIT = 8900;          // centidegrees; at the pole the hour angle and the bearing have no meaning
var RISE_ZENITH = 90.833;      // degrees: NOAA's refraction-and-disc zenith for rising and setting
var DEG = Math.PI / 180;
var COS_RISE = Math.cos(RISE_ZENITH * DEG);

function isInt(v) {
  return typeof v === "number" && isFinite(v) && Math.floor(v) === v;
}

function q(x) {                // the one quantizer: floor(x + 0.5), the same in every language
  return Math.floor(x + 0.5);
}

/* checkInputs({lat, grain, band}) -> { ok: true, lat, grain, band } | { ok: false, reason }
   lat: integer centidegrees in [-8900, 8900]. grain: integer minutes in [1, 1440] dividing 1440 (default 10).
   band: null or [lo, hi] integer centidegrees, lo <= hi, both within the limit; a latitude outside it is refused. */
function checkInputs(o) {
  if (o === null || typeof o !== "object" || Array.isArray(o)) return { ok: false, reason: "inputs-not-object" };
  var lat = o.lat, grain = o.grain === undefined ? 10 : o.grain, band = o.band === undefined ? null : o.band;
  if (!isInt(lat)) return { ok: false, reason: "lat-not-int" };
  if (lat < -LAT_LIMIT || lat > LAT_LIMIT) return { ok: false, reason: "lat-beyond-limit" };
  if (!isInt(grain) || grain < 1 || grain > DAY_MINUTES) return { ok: false, reason: "grain-not-int-in-range" };
  if (DAY_MINUTES % grain !== 0) return { ok: false, reason: "grain-not-divisor-of-1440" };
  if (band !== null) {
    if (!Array.isArray(band) || band.length !== 2 || !isInt(band[0]) || !isInt(band[1])) {
      return { ok: false, reason: "band-not-int-pair" };
    }
    if (band[0] > band[1] || band[0] < -LAT_LIMIT || band[1] > LAT_LIMIT) return { ok: false, reason: "band-malformed" };
    if (lat < band[0] || lat > band[1]) return { ok: false, reason: "lat-out-of-band" };
  }
  return { ok: true, lat: lat, grain: grain, band: band };
}

function gammaAt(day, minute) {
  return 2 * Math.PI / YEAR_DAYS * (day - 1 + (minute / 60 - 12) / 24);
}

function eqtimeOf(g) {
  return 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
}

function declOf(g) {
  return 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
}

/* sky(latC, day, minute) -> { cz, ha, decl, phi }: THE ONE TIME MODEL (v2, D9). Every reading of the sun goes through
   here with gamma at its own minute: a slot's height and bearing, and whether a minute is lit. cz is cos(zenith). */
function sky(latC, day, minute) {
  var g = gammaAt(day, minute), decl = declOf(g), eq = eqtimeOf(g);
  var phi = latC / 100 * DEG;
  var ha = ((minute + eq) / 4 - 180) * DEG;
  var cz = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  return { cz: cz, ha: ha, decl: decl, phi: phi };
}

/* position(latC, day, minute) -> { alt, az } in float degrees, at a local mean minute of a day. */
function position(latC, day, minute) {
  var s = sky(latC, day, minute), cz = s.cz, ha = s.ha, phi = s.phi;
  if (cz > 1) cz = 1;
  if (cz < -1) cz = -1;
  var alt = 90 - Math.acos(cz) / DEG;
  var az = 180 + Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(s.decl) * Math.cos(phi)) / DEG;
  return { alt: alt, az: az };
}

/* isUp(latC, day, minute) -> boolean: the sun's centre is at or above the rising zenith (90.833 deg) at that minute. */
function isUp(latC, day, minute) {
  return sky(latC, day, minute).cz >= COS_RISE;
}

/* edges(light) -> { sunrise, sunset, dayLength, polar }: what a day's light runs say, in the words a tenant reads.
   light is the day's up minutes as half-open runs [start, end) on the day's own clock, 0 <= start < end <= 1440,
   in order, at most two. dayLength is the minutes up. sunrise is the minute the sun rises inside this day (the first
   run that starts after minute 0), sunset the minute it sets inside this day (the last run that ends before 1440);
   either is null when the day holds no such event (the sun was already up at minute 0, or is still up at the day's
   end). No run is polar "night", one run [0, 1440) polar "day". daylight writes these from light, and daylightOk
   re-derives them from light, so a stored field can never say something its runs do not. */
function edges(light) {
  var n = 0, rise = null, set = null, k;
  for (k = 0; k < light.length; k++) n += light[k][1] - light[k][0];
  for (k = 0; k < light.length; k++) if (light[k][0] > 0) { rise = light[k][0]; break; }
  for (k = light.length - 1; k >= 0; k--) if (light[k][1] < DAY_MINUTES) { set = light[k][1]; break; }
  var polar = n === 0 ? "night" : n === DAY_MINUTES ? "day" : null;
  return { sunrise: rise, sunset: set, dayLength: n, polar: polar };
}

/* daylight(latC, day) -> { sunrise, sunset, dayLength, polar, light } | null
   The minutes of the day the sun is up (isUp: the same time model as every slot), as runs on the day's own clock.
   Time runs straight: minute 1439 of a day is followed by minute 0 of the next, never of the same day. So near a
   polar edge a day can open with the last of yesterday's midnight sun, set, and rise again (70.11 S, day 26: up 0-3,
   down 4-21, up 22-1413); two runs hold it, a single window cannot. null when the day has more than two runs (none
   on the scans; build refuses it by name rather than write light that lies). */
function daylight(latC, day) {
  var light = [], start = -1;
  for (var m = 0; m <= DAY_MINUTES; m++) {
    var up = m < DAY_MINUTES && isUp(latC, day, m);
    if (up && start < 0) start = m;
    if (!up && start >= 0) { light.push([start, m]); start = -1; }
  }
  if (light.length > 2) return null;
  var e = edges(light);
  return { sunrise: e.sunrise, sunset: e.sunset, dayLength: e.dayLength, polar: e.polar, light: light };
}

/* build({lat, grain, band}) -> { ok: true, table } | { ok: false, reason }
   table = { v, lat, grain, yearDays, days: [ { d, sunrise, sunset, dayLength, polar, rows: [[alt, az], ...] } ] }
   rows[i] is the sun at minute i*grain; alt and az are integer centidegrees. */
function build(o) {
  var c = checkInputs(o);
  if (!c.ok) return c;
  var days = [], slots = DAY_MINUTES / c.grain;
  for (var d = 1; d <= YEAR_DAYS; d++) {
    var dl = daylight(c.lat, d), rows = [];
    if (dl === null) return { ok: false, reason: "daylight-more-than-two-runs" };
    for (var i = 0; i < slots; i++) {
      var p = position(c.lat, d, i * c.grain), az = q(p.az * 100);
      rows.push([q(p.alt * 100), az >= 36000 ? az - 36000 : az]);   // a bearing is in [0, 36000): north has one name
    }
    days.push({ d: d, sunrise: dl.sunrise, sunset: dl.sunset, dayLength: dl.dayLength, polar: dl.polar, light: dl.light,
      rows: rows });
  }
  return { ok: true, table: { v: VERSION, lat: c.lat, grain: c.grain, yearDays: YEAR_DAYS, days: days } };
}

/* canonical(table) -> one string: keys in a fixed order, no spaces, one line. The bytes a tenant pins. */
function canonical(t) {
  var parts = [];
  for (var k = 0; k < t.days.length; k++) {
    var x = t.days[k];
    parts.push('{"d":' + x.d + ',"sunrise":' + x.sunrise + ',"sunset":' + x.sunset + ',"dayLength":' + x.dayLength +
      ',"polar":' + (x.polar === null ? "null" : '"' + x.polar + '"') + ',"light":' + JSON.stringify(x.light) +
      ',"rows":' + JSON.stringify(x.rows) + "}");
  }
  return '{"v":' + t.v + ',"lat":' + t.lat + ',"grain":' + t.grain + ',"yearDays":' + t.yearDays +
    ',"days":[' + parts.join(",") + "]}";
}

/* cellOk(r) -> boolean: one row, [alt, az], integer centidegrees, alt in [-9000, 9000], az in [0, 36000). */
function cellOk(r) {
  return Array.isArray(r) && r.length === 2 && isInt(r[0]) && isInt(r[1]) && r[0] >= -9000 && r[0] <= 9000 &&
    r[1] >= 0 && r[1] < 36000;
}

/* daylightOk(x) -> boolean: one day's daylight in the form build writes it, in O(1). light is at most two runs of
   integers, 0 <= start < end <= 1440, in order with a dark gap between; and sunrise, sunset, dayLength and polar are
   exactly what edges() derives from light. One predicate: checkTable runs it on every day, the readers on the day they
   read, so the two can never disagree about what a day is. */
function daylightOk(x) {
  var L = x.light;
  if (!Array.isArray(L) || L.length > 2) return false;
  for (var k = 0; k < L.length; k++) {
    var r = L[k];
    if (!Array.isArray(r) || r.length !== 2 || !isInt(r[0]) || !isInt(r[1]) || r[0] < 0 || r[0] >= r[1] ||
        r[1] > DAY_MINUTES) return false;
    if (k > 0 && r[0] <= L[k - 1][1]) return false;
  }
  var e = edges(L);
  return x.sunrise === e.sunrise && x.sunset === e.sunset && x.dayLength === e.dayLength && x.polar === e.polar;
}

/* checkTable(table) -> { ok: true } | { ok: false, reason }: the shape a reader may trust. */
function checkTable(t) {
  if (t === null || typeof t !== "object" || Array.isArray(t)) return { ok: false, reason: "table-not-object" };
  if (t.v !== VERSION) return { ok: false, reason: "table-version" };
  var c = checkInputs({ lat: t.lat, grain: t.grain });
  if (!c.ok) return { ok: false, reason: "table-" + c.reason };
  if (t.yearDays !== YEAR_DAYS || !Array.isArray(t.days) || t.days.length !== YEAR_DAYS) {
    return { ok: false, reason: "table-days" };
  }
  var slots = DAY_MINUTES / t.grain;
  for (var k = 0; k < YEAR_DAYS; k++) {
    var x = t.days[k];
    if (x === null || typeof x !== "object" || x.d !== k + 1) return { ok: false, reason: "table-day-order" };
    if (!Array.isArray(x.rows) || x.rows.length !== slots) return { ok: false, reason: "table-rows" };
    for (var i = 0; i < slots; i++) {
      if (!cellOk(x.rows[i])) return { ok: false, reason: "table-cell" };
    }
    if (!daylightOk(x)) return { ok: false, reason: "table-daylight" };
  }
  return { ok: true };
}

/* dayOf(table, day) -> { ok: true, x } | { ok: false, reason }: the O(1) shape a reader needs before it reads one day.
   It refuses by name what would otherwise throw; it is not checkTable (a whole table is checked once, where pinned). */
function dayOf(t, day) {
  if (t === null || typeof t !== "object" || Array.isArray(t)) return { ok: false, reason: "table-not-object" };
  if (!Array.isArray(t.days) || t.days.length !== YEAR_DAYS) return { ok: false, reason: "table-days" };
  if (!isInt(day) || day < 1 || day > YEAR_DAYS) return { ok: false, reason: "day-out-of-range" };
  var x = t.days[day - 1];
  if (x === null || typeof x !== "object" || Array.isArray(x)) return { ok: false, reason: "table-days" };
  // The header and the record's identity, as checkTable reads them (F2, read 3): a wrong version or year, or a record
  // that is not the day asked for, is refused by checkTable's own reason, never read as that day.
  if (t.v !== VERSION) return { ok: false, reason: "table-version" };
  if (t.yearDays !== YEAR_DAYS) return { ok: false, reason: "table-days" };
  if (x.d !== day) return { ok: false, reason: "table-day-order" };
  if (!daylightOk(x)) return { ok: false, reason: "table-daylight" };   // the same predicate checkTable runs (F2, read 2)
  return { ok: true, x: x };
}

/* isLit(x, minute) -> boolean: is the minute in one of the day's light runs. Time runs straight (D9): no wrap, at most
   two runs to look at. At grain 1 the stored slot and the light are the sun at the same minute, so a lit minute's
   height is never below -0.83 deg and a dark one's never above it. */
function isLit(x, minute) {
  for (var k = 0; k < x.light.length; k++) if (x.light[k][0] <= minute && minute < x.light[k][1]) return true;
  return false;
}

/* lookup(table, day, minute) -> { ok: true, alt, az, lit } | { ok: false, reason }
   Integers only: the slot at or before the minute (floor), and whether the minute is in daylight (isLit). The sim's
   one door into the table; O(1), and every shape it cannot read is refused by name. */
function lookup(t, day, minute) {
  var o = dayOf(t, day);
  if (!o.ok) return o;
  if (!isInt(minute) || minute < 0 || minute >= DAY_MINUTES) return { ok: false, reason: "minute-out-of-range" };
  if (!isInt(t.grain) || t.grain < 1 || DAY_MINUTES % t.grain !== 0) return { ok: false, reason: "table-grain" };
  var x = o.x;
  if (!Array.isArray(x.rows) || x.rows.length !== DAY_MINUTES / t.grain) return { ok: false, reason: "table-rows" };
  var r = x.rows[Math.floor(minute / t.grain)];                         // the day's row count, as checkTable (F2, read 3)
  if (!Array.isArray(r) || r.length !== 2) return { ok: false, reason: "table-rows" };
  if (!cellOk(r)) return { ok: false, reason: "table-cell" };          // the same predicate checkTable runs (F2, read 2)
  return { ok: true, alt: r[0], az: r[1], lit: isLit(x, minute) };
}

/* photoperiod(table, day) -> { ok: true, sunrise, sunset, dayLength, polar, light } | { ok: false, reason } */
function photoperiod(t, day) {
  var o = dayOf(t, day);
  if (!o.ok) return o;
  var x = o.x;
  return { ok: true, sunrise: x.sunrise, sunset: x.sunset, dayLength: x.dayLength, polar: x.polar,
    light: x.light.map(function (r) { return [r[0], r[1]]; }) };
}

/* dark(table, day) -> { ok: true, dark: [[start, end), ...] } | { ok: false, reason }
   The day's dark minutes as half-open runs on the same straight clock: the complement of light in [0, 1440), in order,
   at most three (Outside Read the-plat-sun-table/3, finding 1). A night is never read off the edges: near a polar edge
   [sunset, next sunrise) misses real dark (70.11 S, day 26: dark 4-21 and 1414 onward, sunrise 22, sunset 1414). A night
   that crosses midnight is one day's last dark run ending at 1440 and the next day's first starting at 0; a caller that
   wants it whole joins the two, and nothing else joins. Every minute is lit (isLit) or dark, never both. */
function dark(t, day) {
  var o = dayOf(t, day);
  if (!o.ok) return o;
  var L = o.x.light, out = [], at = 0;
  for (var k = 0; k < L.length; k++) { if (L[k][0] > at) out.push([at, L[k][0]]); at = L[k][1]; }
  if (at < DAY_MINUTES) out.push([at, DAY_MINUTES]);
  return { ok: true, dark: out };
}

/* split(dayMinutes) -> { ok: true, sunrise, sunset, dayLength } | { ok: false, reason }
   A declared day/night split (a "12/12" preset) as a window centred on minute 720: no sun position, just the window. */
function split(dayMinutes) {
  if (!isInt(dayMinutes) || dayMinutes < 0 || dayMinutes > DAY_MINUTES) return { ok: false, reason: "split-not-int-in-range" };
  var rise = 720 - Math.floor(dayMinutes / 2);
  return { ok: true, sunrise: rise, sunset: rise + dayMinutes, dayLength: dayMinutes };
}

/* check(table) -> { ok: true, drift: [] } | { ok: true, drift: [{ d, field, pinned, here }...] } | { ok: false, reason }
   Re-derives the table on this engine and names every value that differs from the pinned one. Empty drift means
   this engine agrees with the pin byte for byte. */
function check(t) {
  var c = checkTable(t);
  if (!c.ok) return c;
  var b = build({ lat: t.lat, grain: t.grain }).table, drift = [];
  for (var k = 0; k < YEAR_DAYS; k++) {
    var x = t.days[k], y = b.days[k];
    ["sunrise", "sunset", "dayLength", "polar"].forEach(function (f) {
      if (x[f] !== y[f]) drift.push({ d: k + 1, field: f, pinned: x[f], here: y[f] });
    });
    if (JSON.stringify(x.light) !== JSON.stringify(y.light)) {
      drift.push({ d: k + 1, field: "light", pinned: x.light, here: y.light });
    }
    for (var i = 0; i < x.rows.length; i++) {
      if (x.rows[i][0] !== y.rows[i][0]) drift.push({ d: k + 1, field: "alt@" + i, pinned: x.rows[i][0], here: y.rows[i][0] });
      if (x.rows[i][1] !== y.rows[i][1]) drift.push({ d: k + 1, field: "az@" + i, pinned: x.rows[i][1], here: y.rows[i][1] });
    }
  }
  return { ok: true, drift: drift };
}

var api = {
  EDGE: EDGE, VERSION: VERSION, YEAR_DAYS: YEAR_DAYS, LAT_LIMIT: LAT_LIMIT, RISE_ZENITH: RISE_ZENITH,
  q: q, checkInputs: checkInputs, position: position, isUp: isUp, daylight: daylight, build: build, canonical: canonical,
  checkTable: checkTable, lookup: lookup, photoperiod: photoperiod, dark: dark, split: split, check: check
};

if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts["sun-table"] = api; }

var HELP = "sun-table — a year of integer sunlight for a latitude.\n\n" +
  "  node sun-table.js --lat C [--grain M] [--band LO:HI]        print the canonical table\n" +
  "  node sun-table.js --lat C [--grain M] --at DAY:MINUTE       one reading: alt az lit + the day's photoperiod\n" +
  "  node sun-table.js --split DAYMINUTES                         a declared day window centred on minute 720\n" +
  "  node sun-table.js --check FILE                               re-derive a pinned table; list any drift\n\n" +
  "  C: latitude in integer centidegrees, -8900..8900 (Portland, Maine is 4366). M: minutes per slot, dividing 1440\n" +
  "  (default 10). DAY 1..365. MINUTE 0..1439 on the lot's mean solar clock.\n\n" +
  "Exit: 0 ok · 3 refused (inputs, table) or drift found · 2 usage.\n\nEdge: " + EDGE + "\n";

function cli(argv, out, err) {
  var o = {}, at = null, splitArg = null, checkFile = null;
  for (var i = 0; i < argv.length; i++) {
    var a = argv[i], v = argv[i + 1];
    if (a === "--help" || a === "-h") { out(HELP); return 0; }
    if (a === "--lat" || a === "--grain" || a === "--split") {
      if (v === undefined || !/^-?\d+$/.test(v)) { err("usage: " + a + " needs an integer\n"); return 2; }
      if (a === "--lat") o.lat = Number(v); else if (a === "--grain") o.grain = Number(v); else splitArg = Number(v);
      i++;
    } else if (a === "--band") {
      var m = /^(-?\d+):(-?\d+)$/.exec(v || "");
      if (!m) { err("usage: --band LO:HI\n"); return 2; }
      o.band = [Number(m[1]), Number(m[2])]; i++;
    } else if (a === "--at") {
      var n = /^(\d+):(\d+)$/.exec(v || "");
      if (!n) { err("usage: --at DAY:MINUTE\n"); return 2; }
      at = [Number(n[1]), Number(n[2])]; i++;
    } else if (a === "--check") {
      if (v === undefined) { err("usage: --check FILE\n"); return 2; }
      checkFile = v; i++;
    } else { err("usage: unknown argument " + a + "\n" + HELP); return 2; }
  }
  if (splitArg !== null) {
    var s = split(splitArg);
    if (!s.ok) { err("REFUSED " + s.reason + "\n"); return 3; }
    out(JSON.stringify(s) + "\n"); return 0;
  }
  if (checkFile !== null) {
    var t;
    try { t = JSON.parse(require("fs").readFileSync(checkFile, "utf8")); } catch (e) { err("REFUSED table-unreadable\n"); return 3; }
    var c = check(t);
    if (!c.ok) { err("REFUSED " + c.reason + "\n"); return 3; }
    if (c.drift.length) {
      out("DRIFT " + c.drift.length + " value(s) differ on this engine\n");
      c.drift.slice(0, 20).forEach(function (x) { out(JSON.stringify(x) + "\n"); });
      return 3;
    }
    out("SAME the pinned table re-derives byte for byte on this engine\n"); return 0;
  }
  if (o.lat === undefined) { err("usage: --lat is required\n" + HELP); return 2; }
  var b = build(o);
  if (!b.ok) { err("REFUSED " + b.reason + "\n"); return 3; }
  if (at !== null) {
    var r = lookup(b.table, at[0], at[1]);
    if (!r.ok) { err("REFUSED " + r.reason + "\n"); return 3; }
    out(JSON.stringify({ alt: r.alt, az: r.az, lit: r.lit, day: photoperiod(b.table, at[0]) }) + "\n"); return 0;
  }
  out(canonical(b.table) + "\n"); return 0;
}

if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  process.exitCode = cli(process.argv.slice(2), function (s) { process.stdout.write(s); },
    function (s) { process.stderr.write(s); });
}
})();
