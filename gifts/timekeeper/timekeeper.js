#!/usr/bin/env node
/* timekeeper.js — a dependency-free, deterministic reducer that counts elapsed time and knows what stops it.

   WHY THIS EXISTS. Every app that shows how long you've been at something writes the same code and gets the same things
   wrong: the count runs under an open settings window, runs in a locked phone, starts again when you close a window over a
   paused game, adds nine hours to a laptop shut overnight, and stops for two people because one of them stepped away.

   THE RULES (the whole contract).
     * A count belongs to somebody. Say whose: person, shared, world, day or machine. What stops it follows from that.
     * Stops are a set. Each is a reason, and it runs again only when every one of them is gone.
     * A reason that doesn't stop this kind is heard and changes nothing, so an app can report all it notices.
     * With sleptTicks set, a gap that long between two events means the machine was asleep, and the gap isn't counted.
     * Time is a tick you supply. Nothing here reads a clock or sets a timer.

   THE INPUT. The typed stream input-event-router emits ({seq, t, type, payload}). Four types: stop and go with
   payload.why, pace with payload.percent, and beat (nothing happened, and we're awake).

   USAGE
     node timekeeper.js [--whose KIND] [--slept N] [--start T] [--at T] < events.jsonl
     node timekeeper.js --kinds
     node timekeeper.js --help

   Released under MIT. Its edge, printed in the README and --help: this counts elapsed ticks from a typed event stream and
   says what stopped the count; it does NOT read a clock or schedule a timer, does NOT decide whether anybody is there (you
   tell it), does NOT draw or format a time, and does NOT keep a history of the stops.
*/
"use strict";
(function () {

var EDGE = "timekeeper counts elapsed ticks from a typed event stream and says what stopped the count; it does NOT read a " +
  "clock or schedule a timer, does NOT decide whether anybody is there (you tell it), does NOT draw or format a time, and " +
  "does NOT keep a history of the stops.";

var WHOSE = {
  person: { counts: "time somebody spends on something", stops: ["paused", "away", "covered", "busy", "quiet", "asleep"] },
  shared: { counts: "time two or more people are in together", stops: ["agreed"] },
  world: { counts: "time in a made place", stops: ["paused", "away", "covered", "busy", "asleep"] },
  day: { counts: "the day outside", stops: [] },
  machine: { counts: "a wait, a save or a heartbeat nobody is shown", stops: [] }
};
var REASONS = ["paused", "away", "covered", "busy", "quiet", "asleep", "agreed"];
var TYPES = ["stop", "go", "pace", "beat"];
var DEFAULT_CONFIG = { whose: "person", sleptTicks: null };
var MOST = Number.MAX_SAFE_INTEGER || 9007199254740991;

function isInt(v) { return typeof v === "number" && isFinite(v) && Math.floor(v) === v; }
function isPlainObject(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
function known(whose) { return typeof whose === "string" && Object.prototype.hasOwnProperty.call(WHOSE, whose); }
function heard(whose, why) { return WHOSE[whose].stops.indexOf(why) !== -1; }

/* checkConfig(cfg) -> { ok: true, cfg } | { ok: false, reason } */
function checkConfig(cfg) {
  var c = cfg === undefined ? DEFAULT_CONFIG : cfg;
  if (!isPlainObject(c)) return { ok: false, reason: "config-not-object" };
  var w = c.whose === undefined ? DEFAULT_CONFIG.whose : c.whose;
  if (!known(w)) return { ok: false, reason: "whose-not-known" };
  var s = c.sleptTicks === undefined ? DEFAULT_CONFIG.sleptTicks : c.sleptTicks;
  if (s !== null && !(isInt(s) && s >= 1)) return { ok: false, reason: "slept-not-positive-int" };
  return { ok: true, cfg: { whose: w, sleptTicks: s } };
}

/* runs(whose, reasons) -> boolean: does this kind of count run while these are so? For an app that keeps its own record.
   A reason that isn't one of ours ("" for "nothing's stopping it") stops nothing. An unknown kind throws: it's a typing slip. */
function runs(whose, reasons) {
  if (!known(whose)) throw new Error("Whose time is it? One of " + Object.keys(WHOSE).join(", ") + ", not " + String(whose));
  return !(reasons || []).some(function (r) { return heard(whose, r); });
}

/* state0(startTick, before) — the first state. Five fields, never a history.
   ran: hundredths of a tick counted; last: the last tick seen; percent: the speed (100 is ordinary); held: the reasons
   stopping it now; count: events folded. `before` is whole ticks already counted, for picking a saved count back up.
   A start that isn't a whole number throws: answering 0 would quietly lose somebody's time. */
function state0(startTick, before) {
  var s = startTick === undefined ? 0 : startTick, b = before === undefined ? 0 : before;
  if (!isInt(s) || s < 0) throw new Error("The start is a whole number of ticks, not " + String(startTick));
  if (!isInt(b) || b < 0 || b * 100 > MOST) throw new Error("The time already counted is a whole number of ticks, not " + String(before));
  return { ran: b * 100, last: s, percent: 100, held: [], count: 0 };
}

/* The count at tick t, in hundredths: the one place a span is added up. */
function upTo(state, t, cfg) {
  var span = t - state.last;
  if (state.held.length > 0) return state.ran;
  if (cfg.sleptTicks !== null && span >= cfg.sleptTicks && heard(cfg.whose, "asleep")) return state.ran;
  return state.ran + span * state.percent;
}

function whole(ran) { return Math.floor(ran / 100); }

function lookAt(state, t, cfg) {
  if (!isInt(t) || t < 0) return { reject: "tick-not-int" };
  if (t < state.last) return { reject: "tick-decrease" };
  var ran = upTo(state, t, cfg);
  return ran <= MOST ? { ran: ran, reject: null } : { reject: "past-counting" };
}

/* read(state, t, cfg) -> { ran, running, held, reject }: the count at tick t, with no event at t. */
function read(state, t, cfg) {
  var c = checkConfig(cfg);
  var now = c.ok ? lookAt(state, t, c.cfg) : { reject: c.reason };
  if (now.reject) return { ran: null, running: null, held: null, reject: now.reject };
  return { ran: whole(now.ran), running: state.held.length === 0, held: state.held.slice(), reject: null };
}

function refuse(state, reason) { return { state: state, emit: null, reject: { reason: reason } }; }

/* step(state, event, cfg) -> { state, emit, reject }
   The pure reducer. emit = { t, type, ran, running, held }. A refused event leaves the state exactly as it was. */
function step(state, event, cfg) {
  var c = checkConfig(cfg);
  if (!c.ok) return refuse(state, c.reason);
  if (!isPlainObject(event)) return refuse(state, "event-not-object");
  if (TYPES.indexOf(event.type) === -1) return refuse(state, "type-not-known");
  var p = isPlainObject(event.payload) ? event.payload : {};
  if ((event.type === "stop" || event.type === "go") && REASONS.indexOf(p.why) === -1) return refuse(state, "why-not-known");
  if (event.type === "pace" && !(isInt(p.percent) && p.percent >= 0 && p.percent <= 10000)) return refuse(state, "percent-not-known");
  var now = lookAt(state, event.t, c.cfg);
  if (now.reject) return refuse(state, now.reject);
  var held = state.held;
  if (event.type === "stop" && heard(c.cfg.whose, p.why) && held.indexOf(p.why) === -1) held = held.concat([p.why]);
  if (event.type === "go") held = held.filter(function (r) { return r !== p.why; });
  var next = { ran: now.ran, last: event.t, percent: event.type === "pace" ? p.percent : state.percent,
    held: held.slice(), count: state.count + 1 };
  return { state: next, reject: null,
    emit: { t: event.t, type: event.type, ran: whole(next.ran), running: held.length === 0, held: held.slice() } };
}

/* foldLog(events, cfg, startTick, before) -> { state, emits, reject } — in order, halting at the first refusal. */
function foldLog(events, cfg, startTick, before) {
  var s = state0(startTick, before);
  var emits = [];
  for (var i = 0; i < events.length; i++) {
    var r = step(s, events[i], cfg);
    if (r.reject) return { state: s, emits: emits, reject: { index: i, reason: r.reject.reason } };
    s = r.state;
    emits.push(r.emit);
  }
  return { state: s, emits: emits, reject: null };
}

/* render(state) -> a deterministic one-line text frame (the headless surface). */
function render(state) {
  return "timekeeper ran=" + whole(state.ran) + " held=" + (state.held.length ? state.held.join(",") : "-") +
    " percent=" + state.percent + " last=" + state.last + " count=" + state.count;
}

var api = { step: step, read: read, runs: runs, foldLog: foldLog, render: render, state0: state0, checkConfig: checkConfig,
  WHOSE: WHOSE, REASONS: REASONS, TYPES: TYPES, DEFAULT_CONFIG: DEFAULT_CONFIG, EDGE: EDGE };

if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") {
  window.ForestGifts = window.ForestGifts || {};
  window.ForestGifts.timekeeper = api;
}

/* The CLI: fold a JSONL stream from stdin; print each emit, the final render and, with --at, the count at T. It sets
   process.exitCode and returns; ending the process early cuts a long fold off in a pipe. */
function cli() {
  var argv = process.argv.slice(2);
  var HELP = "usage: node timekeeper.js [--whose KIND] [--slept N] [--start T] [--at T] < events.jsonl\n" +
    "  folds a typed event stream (input-event-router's output: one {seq,t,type,payload} per line)\n" +
    "  types: stop and go with payload.why, pace with payload.percent, beat\n" +
    "  --whose KIND  whose time it is: " + Object.keys(WHOSE).join(", ") + " (default: person)\n" +
    "  --slept N     a gap of N ticks between events means the machine was asleep (default: off)\n" +
    "  --start T     the tick the count starts from (default: 0)\n" +
    "  --at T        after the fold, print the count at tick T\n" +
    "  --kinds       print each kind and what stops it\n" +
    "  prints one JSON emit per event, then the render\n" +
    "  exit 0 folded, 3 an event was refused, 2 usage or a refused config\n" +
    "edge: " + EDGE + "\n";
  function say(line) { process.stdout.write(line + "\n"); }
  function usage(why) { process.stderr.write(why + "\n" + HELP); process.exitCode = 2; }
  var cfg = {}, start = 0, atT = null;
  for (var i = 0; i < argv.length; i++) {
    var a = argv[i];
    if (a === "--help" || a === "-h") { process.stdout.write(HELP); return; }
    if (a === "--kinds") {
      Object.keys(WHOSE).forEach(function (k) { say(k + ": " + WHOSE[k].counts + ". Stopped by: " + (WHOSE[k].stops.join(", ") || "nothing")); });
      return;
    }
    if (["--whose", "--slept", "--start", "--at"].indexOf(a) === -1) return usage("unknown flag " + a);
    var v = argv[++i];
    if (v === undefined) return usage(a + " needs a value");
    if (a === "--whose") { cfg.whose = v; continue; }
    if (!/^[0-9]+$/.test(v)) return usage(a + " needs a whole number");
    if (a === "--slept") cfg.sleptTicks = Number(v); else if (a === "--start") start = Number(v); else atT = Number(v);
  }
  var c = checkConfig(cfg);
  if (!c.ok) return usage("refused config: " + c.reason);
  var text = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", function (d) { text += d; });
  process.stdin.on("end", function () {
    var lines = text.split("\n").filter(function (l) { return l.trim().length > 0; });
    var state = state0(start);
    for (var n = 0; n < lines.length; n++) {
      var event = null;
      try { event = JSON.parse(lines[n]); } catch (e) { say("refused " + n + " not-json"); process.exitCode = 3; return; }
      var r = step(state, event, c.cfg);
      if (r.reject) { say("refused " + n + " " + r.reject.reason); process.exitCode = 3; return; }
      state = r.state;
      say(JSON.stringify(r.emit));
    }
    say(render(state));
    if (atT === null) return;
    var m = read(state, atT, c.cfg);
    if (m.reject) { say("refused at " + m.reject); process.exitCode = 3; return; }
    say("at " + atT + " ran=" + m.ran + " running=" + (m.running ? "yes" : "no") + " held=" + (m.held.length ? m.held.join(",") : "-"));
  });
}
if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) cli();

})();
