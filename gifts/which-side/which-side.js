#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// which-side: which shape on a map is this spot in, how far off's the line, and is that too close to say?
// It says what the map you gave it says about a spot; it does NOT know how good the map is, and it's never a survey.
//
//   const { open } = require('./which-side.js');
//   const map = open(geojson, { name, flat })
//     geojson: any GeoJSON with polygons in it, or a list of them     name: the property your map calls each shape by, 'name'
//     flat: true for a map that isn't of the earth: a floor, a game, a page. Then everything's in the map's own units, and up is north
//   map.at([lon, lat], off) -> { in, edge, way, to, sure, maybe }
//     off: how far out the map could be, in meters, and your spot too if it came from a phone. Add them. Leave it out and sure is null, since nobody's said
//     in: the names of the shapes it's in, [] when nothing on the map covers it     edge: meters to the nearest line of any shape     way: which way that is     to: the nearest spot on that line
//     sure: true when no line's within `off`, so the answer's the same everywhere that near you     maybe: every shape whose line is within `off`. Those are the ones it could be wrong about
//   map.nearest([lon, lat], want) -> { name, far, way, to }, or null when there isn't one. want is a name; leave it out for the nearest of any. far is 0 when you're in it
//   map.names     map.skipped: how many things in the file were a pin or a line or empty, and have no inside
//
// HOW. Go straight east from the spot and count the lines you cross. Odd, you're in. A spot right on a line two shapes share is put in one of them, never both, never neither, and it's never sure.
(function (root) {
  'use strict';
  const RAD = Math.PI / 180, A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F), WAYS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const EDGE = "which-side says what the map you gave it says about a spot; it does NOT know how good the map is, and it's never a survey.";
  const stop = (s) => { throw new Error('which-side: ' + s); };
  // meters in a degree east and a degree north, at a latitude, on the WGS 84 earth
  function degree(lat) { const s = Math.sin(lat * RAD), w = Math.sqrt(1 - E2 * s * s); return [A * Math.cos(lat * RAD) / w * RAD, A * (1 - E2) / (w * w * w) * RAD]; }
  // a line is always read from its lower end. Two neighbors draw the same line opposite ways, and rounding would give them two answers
  function crosses([ax, ay], [bx, by], x, y) { if ((ay > y) === (by > y)) return false; if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay]; return x < (bx - ax) * (y - ay) / (by - ay) + ax; }
  function odds(rings, x, y) { let odd = false; for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (crosses(ring[j], ring[i], x, y)) odd = !odd; return odd; }
  const holds = (s, x, y) => x >= s.box[0] && x <= s.box[2] && y >= s.box[1] && y <= s.box[3] && s.parts.some((rings) => odds(rings, x, y));

  function open(geojson, o) {
    const { name = 'name', flat = false } = o || {}, shapes = []; let skipped = 0;
    function take(g, called) {
      if (g && g.type === 'GeometryCollection') { (g.geometries || []).forEach((one) => take(one, called)); return; }
      const parts = g && g.type === 'Polygon' ? [g.coordinates || []] : g && g.type === 'MultiPolygon' ? g.coordinates || [] : null; if (!parts || !parts.some((rings) => rings.length)) { skipped++; return; }
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const rings of parts) for (const ring of rings) {
        if (!Array.isArray(ring) || ring.length < 3) stop('a shape needs three corners or more: ' + called);
        for (const p of ring) {
          if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) stop('a corner is two numbers: ' + called);
          if (!flat && !(Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) stop(p[0] + ', ' + p[1] + " isn't a longitude and a latitude. If the map's in feet or meters, it's flat: true");
          box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]);
        }
      }
      shapes.push({ name: called, parts, box });
    }
    let count = 0; (function each(g) {
      if (Array.isArray(g)) return g.forEach(each); if (g && g.type === 'FeatureCollection') return (g.features || []).forEach(each);
      count++; const own = g && g.type === 'Feature' ? g.properties && g.properties[name] : undefined, called = own === undefined || own === null || own === '' ? '#' + count : String(own); take(g && g.type === 'Feature' ? g.geometry : g, called);
    })(geojson);
    if (!shapes.length) stop('there are no shapes with an inside on this map');
    const turns = flat ? [0] : [0, -360, 360];

    function spot(p) { if (!Array.isArray(p) || p.length < 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) stop('a spot is two numbers, longitude first'); if (!flat && !(Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85)) stop("a spot is longitude first and then latitude, and no nearer a pole than 85"); return [p[0], p[1], ...(flat ? [1, 1] : degree(p[1]))]; }
    // the nearest a shape's line comes to the spot, or null when it's all farther than `most`
    function line(s, [x, y, wide, tall], most) {
      let best = null, least = most;
      for (const turn of turns) {
        const X = x - turn; if (Math.hypot(Math.max(s.box[0] - X, 0, X - s.box[2]) * wide, Math.max(s.box[1] - y, 0, y - s.box[3]) * tall) > least) continue;
        for (const rings of s.parts) for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const ax = (ring[j][0] - X) * wide, ay = (ring[j][1] - y) * tall, dx = (ring[i][0] - X) * wide - ax, dy = (ring[i][1] - y) * tall - ay, long = dx * dx + dy * dy, t = long ? -(ax * dx + ay * dy) / long : 0, part = Math.max(0, Math.min(1, t)), east = ax + part * dx, north = ay + part * dy, edge = Math.hypot(east, north);
          if (edge < least || (!best && edge <= least)) { least = edge; best = { edge, east, north }; }
        }
      }
      return best;
    }
    const way = ({ edge, east, north }) => (edge === 0 ? 'here' : WAYS[(Math.round(Math.atan2(east, north) / RAD / 45) + 8) % 8]);
    const to = ({ east, north }, [x, y, wide, tall]) => { const lon = x + east / wide; return [flat ? lon : lon > 180 ? lon - 360 : lon < -180 ? lon + 360 : lon, y + north / tall]; };

    function at(p, off) {
      const here = spot(p), [x, y] = here; if (off !== undefined && !(Number.isFinite(off) && off >= 0)) stop('off is how far out the map could be, 0 or more');
      let near = null; const maybe = [];
      for (const s of shapes) { const one = line(s, here, Math.max(near ? near.edge : Infinity, off || 0)); if (!one) continue; if (!near || one.edge < near.edge) near = one; if (one.edge <= off) maybe.push(s.name); }
      const edge = near.edge; return { in: [...new Set(shapes.filter((s) => holds(s, x, y)).map((s) => s.name))], edge, way: way(near), to: to(near, here), sure: off === undefined ? null : edge > off, maybe: off === undefined ? null : [...new Set(maybe)] };
    }
    function nearest(p, want) {
      const here = spot(p), [x, y] = here; let near = null, which = null;
      for (const s of shapes) { if (want !== undefined && s.name !== want) continue; if (holds(s, x, y)) return { name: s.name, far: 0, way: 'here', to: [x, y] }; const one = line(s, here, near ? near.edge : Infinity); if (one && (!near || one.edge < near.edge)) { near = one; which = s.name; } }
      return near && { name: which, far: near.edge, way: way(near), to: to(near, here) };
    }
    return { at, nearest, names: [...new Set(shapes.map((s) => s.name))], skipped };
  }

  const api = { VERSION: 'v1', EDGE, open };
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ForestGifts = root.ForestGifts || {}; root.ForestGifts['which-side'] = api; }
  if (typeof require === 'function' && typeof module === 'object' && require.main === module) {
    const HELP = 'echo "LON LAT" | node which-side.js MAP.geojson [--off METERS] [--name KEY] [--nearest NAME] [--flat]\n  The spot comes in on its own, so it never lands in your shell\'s history.\n  Exit 0 answered, 3 too close to say or there isn\'t one, 2 the map or the spot can\'t be used.\n  ' + EDGE;
    const fs = require('fs'), argv = process.argv.slice(2), o = {}, files = []; let bad = false;
    for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--flat') o.flat = true; else if (['--off', '--name', '--nearest'].includes(a)) { if (argv[i + 1] === undefined) bad = true; else o[a.slice(2)] = argv[++i]; } else if (a.startsWith('--') && a !== '--help') bad = true; else files.push(a); }
    if (files.includes('--help')) console.log(HELP); else if (bad || files.length !== 1) { console.error(HELP); process.exitCode = 2; } else {
      try {
        const map = open(JSON.parse(fs.readFileSync(files[0], 'utf8')), o), words = fs.readFileSync(0, 'utf8').trim().split(/[\s,]+/), p = words.map(Number); if (p.length !== 2 || words[0] === '') stop('one spot, two numbers, longitude first'); if (o.off !== undefined && o.off.trim() === '') stop('off is a number');
        const got = o.nearest === undefined ? map.at(p, o.off === undefined ? undefined : Number(o.off)) : map.nearest(p, o.nearest) || { none: o.nearest };
        console.log(JSON.stringify(got)); process.exitCode = got.sure === false || got.far === undefined && got.none ? 3 : 0;
      } catch (e) { console.error(e.message); process.exitCode = 2; }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
