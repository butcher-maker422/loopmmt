/* test_timekeeper.js — the battery. Every expected number was worked by hand from Blueprint B3.1, never read off the gift.
   Run: node test_timekeeper.js */
"use strict";
var assert = require("assert"), child = require("child_process"), path = require("path"), fs = require("fs");
var FILE = path.join(__dirname, "timekeeper.js"), T = require(FILE);
var passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; } catch (e) { failed++; process.stdout.write("FAIL " + name + "\n  " + (e && e.message) + "\n"); } }
function ev(t, type, arg) { return { t: t, type: type, payload: type === "pace" ? { percent: arg } : arg ? { why: arg } : {} }; }
function ran(events, cfg, at, start, before) { return T.read(T.foldLog(events, cfg, start, before).state, at, cfg).ran; }
var PERSON = { whose: "person" };

// ---- 1. whose time it is ------------------------------------------------------------------------------------------
test("each kind and every reason that stops it, said out in full", function () {
  var said = {}; Object.keys(T.WHOSE).forEach(function (k) { said[k] = T.WHOSE[k].stops.join(" "); });
  assert.deepStrictEqual(said, { person: "paused away covered busy quiet asleep", shared: "agreed", world: "paused away covered busy asleep", day: "", machine: "" });
  assert.deepStrictEqual(T.REASONS, ["paused", "away", "covered", "busy", "quiet", "asleep", "agreed"]);
});
test("every kind against every reason: runs(), and the count after ten ticks of it, say the same", function () {
  Object.keys(T.WHOSE).forEach(function (k) { T.REASONS.forEach(function (r) {
    var stopsIt = T.WHOSE[k].stops.indexOf(r) >= 0;
    assert.strictEqual(T.runs(k, [r]), !stopsIt, k + " " + r);
    assert.strictEqual(ran([ev(10, "stop", r)], { whose: k }, 20), stopsIt ? 10 : 20, k + " " + r);
  }); });
});
test("runs(): nothing stopping it, no reasons at all, and one of several", function () {
  assert.strictEqual(T.runs("person", [""]), true); assert.strictEqual(T.runs("person"), true); assert.strictEqual(T.runs("person", []), true);
  assert.strictEqual(T.runs("person", ["agreed", "busy"]), false); assert.strictEqual(T.runs("shared", ["away", "busy"]), true);
});
test("runs(): a kind that isn't one of the five throws and says the five", function () {
  ["mine", "constructor", "__proto__", undefined, 3].forEach(function (k) { assert.throws(function () { T.runs(k, []); }, /person, shared, world, day, machine/); });
});

// ---- 2. stops are a set --------------------------------------------------------------------------------------------
test("closing Settings doesn't end their pause", function () {
  var log = [ev(10, "stop", "paused"), ev(20, "stop", "busy"), ev(30, "go", "busy")];
  assert.strictEqual(ran(log, PERSON, 90), 10);
  assert.strictEqual(ran(log.concat([ev(100, "go", "paused")]), PERSON, 105), 15);
});
test("the same reason twice is one reason, and a go for one that isn't there changes nothing", function () {
  var s = T.foldLog([ev(1, "stop", "away"), ev(2, "stop", "away")], PERSON).state; assert.deepStrictEqual(s.held, ["away"]);
  assert.strictEqual(ran([ev(1, "stop", "away"), ev(2, "stop", "away"), ev(3, "go", "away")], PERSON, 10), 8);
  assert.strictEqual(ran([ev(5, "go", "busy")], PERSON, 10), 10);
});
test("a match two people are in doesn't stop for one of them", function () {
  assert.strictEqual(ran([ev(10, "stop", "away"), ev(20, "stop", "paused"), ev(30, "stop", "covered")], { whose: "shared" }, 50), 50);
  assert.strictEqual(ran([ev(10, "stop", "agreed")], { whose: "shared" }, 50), 10);
});

// ---- 3. speed -------------------------------------------------------------------------------------------------------
test("a new speed counts from now on, never what's been counted", function () { assert.strictEqual(ran([ev(10, "pace", 300)], { whose: "world" }, 20), 40); });
test("parts of a tick are kept, and shown rounded down", function () {
  var log = [ev(0, "pace", 33)]; assert.strictEqual(ran(log, PERSON, 3), 0); assert.strictEqual(ran(log, PERSON, 4), 1); assert.strictEqual(ran(log, PERSON, 100), 33);
  for (var i = 1; i <= 100; i++) log.push(ev(i, "beat")); assert.strictEqual(T.foldLog(log, PERSON).state.ran, 3300, "a hundred small steps is one big one");
});
test("no speed, and the fastest", function () { assert.strictEqual(ran([ev(5, "pace", 0)], PERSON, 500), 5); assert.strictEqual(ran([ev(0, "pace", 10000)], PERSON, 7), 700); });

// ---- 4. asleep --------------------------------------------------------------------------------------------------------
test("a gap as long as sleptTicks isn't counted; one short of it is", function () {
  var c = { whose: "person", sleptTicks: 10 };
  assert.strictEqual(ran([ev(5, "beat"), ev(14, "beat")], c, 14), 14); assert.strictEqual(ran([ev(5, "beat"), ev(15, "beat")], c, 15), 5);
  assert.strictEqual(ran([ev(5, "beat"), ev(15, "beat")], c, 16), 6, "and it goes on after");
});
test("read() judges sleep the way the next event will", function () {
  var c = { whose: "person", sleptTicks: 10 }, s = T.foldLog([ev(5, "beat")], c).state;
  [6, 14, 15, 99].forEach(function (t) { assert.strictEqual(T.read(s, t, c).ran, Math.floor(T.step(s, ev(t, "beat"), c).state.ran / 100), "at " + t); });
});
test("a shared count, the day and a machine's wait go on through a sleep; without sleptTicks everything does", function () {
  ["shared", "day", "machine"].forEach(function (k) { assert.strictEqual(ran([ev(5, "beat"), ev(500, "beat")], { whose: k, sleptTicks: 10 }, 500), 500); });
  assert.strictEqual(ran([ev(5, "beat"), ev(500, "beat")], PERSON, 500), 500);
});

// ---- 5. picking a count back up ----------------------------------------------------------------------------------------
test("start and before", function () { assert.strictEqual(ran([ev(110, "beat")], PERSON, 120, 100, 50), 70); assert.deepStrictEqual(T.state0(), { ran: 0, last: 0, percent: 100, held: [], count: 0 }); });
test("a start or a before that isn't a whole number throws, and never quietly answers 0", function () {
  [-1, 1.5, NaN, Infinity, "5", null].forEach(function (v) { assert.throws(function () { T.state0(v); }, /whole number/); assert.throws(function () { T.state0(0, v); }, /whole number/); });
  assert.throws(function () { T.state0(0, 9007199254740991); }, /whole number/);
});

// ---- 6. what it refuses -------------------------------------------------------------------------------------------------
test("each hostile event is refused by name and moves nothing", function () {
  var s = T.foldLog([ev(5, "stop", "busy")], PERSON).state, was = JSON.stringify(s);
  [[null, "event-not-object"], [[], "event-not-object"], ["stop", "event-not-object"], [{ t: 6 }, "type-not-known"], [{ t: 6, type: "constructor" }, "type-not-known"],
    [ev(4, "beat"), "tick-decrease"], [ev(-1, "beat"), "tick-not-int"], [ev(6.5, "beat"), "tick-not-int"], [ev("6", "beat"), "tick-not-int"], [ev(NaN, "beat"), "tick-not-int"],
    [ev(6, "stop"), "why-not-known"], [ev(6, "go", "Busy"), "why-not-known"], [{ t: 6, type: "stop", payload: { why: ["busy"] } }, "why-not-known"], [{ t: 6, type: "stop", payload: "busy" }, "why-not-known"],
    [ev(6, "pace"), "percent-not-known"], [ev(6, "pace", 10001), "percent-not-known"], [ev(6, "pace", -1), "percent-not-known"], [ev(6, "pace", "100"), "percent-not-known"]
  ].forEach(function (p) { var r = T.step(s, p[0], PERSON); assert.strictEqual(r.reject && r.reject.reason, p[1], JSON.stringify(p[0])); assert.strictEqual(r.state, s); assert.strictEqual(r.emit, null); });
  assert.strictEqual(JSON.stringify(s), was);
});
test("past what a whole number can hold, it says so, in step and in read", function () {
  var s = T.state0(0), far = 9007199254740991; assert.strictEqual(T.step(s, ev(far, "beat"), PERSON).reject.reason, "past-counting"); assert.strictEqual(T.read(s, far, PERSON).reject, "past-counting");
  assert.strictEqual(T.read(s, 90071992547409, PERSON).ran, 90071992547409);
});
test("each bad config is refused by name, by checkConfig, step and read", function () {
  [[null, "config-not-object"], [[], "config-not-object"], [{ whose: "mine" }, "whose-not-known"], [{ whose: "constructor" }, "whose-not-known"], [{ whose: null }, "whose-not-known"],
    [{ sleptTicks: 0 }, "slept-not-positive-int"], [{ sleptTicks: 1.5 }, "slept-not-positive-int"], [{ sleptTicks: "9" }, "slept-not-positive-int"]
  ].forEach(function (p) { assert.strictEqual(T.checkConfig(p[0]).reason, p[1]); assert.strictEqual(T.step(T.state0(), ev(1, "beat"), p[0]).reject.reason, p[1]); assert.strictEqual(T.read(T.state0(), 1, p[0]).reject, p[1]); });
  assert.deepStrictEqual(T.checkConfig().cfg, { whose: "person", sleptTicks: null }); assert.deepStrictEqual(T.checkConfig({}).cfg, T.DEFAULT_CONFIG);
});
test("a log halts at its first refusal and keeps what came before", function () {
  var r = T.foldLog([ev(5, "beat"), ev(3, "beat"), ev(9, "beat")], PERSON); assert.deepStrictEqual(r.reject, { index: 1, reason: "tick-decrease" }); assert.strictEqual(r.emits.length, 1); assert.strictEqual(r.state.last, 5);
});

// ---- 7. what it hands back ------------------------------------------------------------------------------------------------
test("the emit and the reading, whole", function () {
  var r = T.step(T.state0(), ev(7, "stop", "covered"), PERSON); assert.deepStrictEqual(r.emit, { t: 7, type: "stop", ran: 7, running: false, held: ["covered"] });
  assert.deepStrictEqual(T.read(r.state, 9, PERSON), { ran: 7, running: false, held: ["covered"], reject: null });
});
test("nothing handed back is a way into the state", function () {
  var r = T.step(T.state0(), ev(7, "stop", "covered"), PERSON); r.emit.held.push("x"); T.read(r.state, 9, PERSON).held.push("y"); assert.deepStrictEqual(r.state.held, ["covered"]);
  var next = T.step(r.state, ev(8, "beat"), PERSON).state; next.held.push("z"); assert.deepStrictEqual(r.state.held, ["covered"]);
});
test("a hundred thousand events, still five fields", function () {
  var s = T.state0(), c = { whose: "person", sleptTicks: 50 };
  for (var i = 1; i <= 100000; i++) s = T.step(s, ev(i, T.TYPES[i % 2], T.REASONS[i % 7]), c).state;
  assert.deepStrictEqual(Object.keys(s).sort(), ["count", "held", "last", "percent", "ran"]); assert.strictEqual(s.count, 100000); assert.ok(s.held.length <= 6);
});
test("replay: the same log, byte for byte, every time (the canonicalizer self-test)", function () {
  var log = [ev(3, "stop", "busy"), ev(9, "go", "busy"), ev(10, "pace", 150), ev(21, "stop", "quiet")], once = function () { var r = T.foldLog(log, PERSON); return JSON.stringify(r) + T.render(r.state); }, a = once();
  for (var i = 0; i < 5; i++) assert.strictEqual(once(), a);
  assert.strictEqual(T.render(T.foldLog(log, PERSON).state), "timekeeper ran=20 held=quiet percent=150 last=21 count=4");
});

// ---- 8. the command line (the AI People and headless surface) -----------------------------------------------------------------
function cli(args, input) { return child.spawnSync("node", [FILE].concat(args), { input: input || "", maxBuffer: 1 << 26 }); }
var lines = function (log) { return log.map(function (e) { return JSON.stringify(e); }).join("\n") + "\n"; };
test("it folds stdin and prints each emit, the render and the count at a tick", function () {
  var r = cli(["--whose", "person", "--slept", "50", "--start", "100", "--at", "140"], lines([ev(110, "stop", "busy"), ev(120, "go", "busy")]));
  assert.strictEqual(r.status, 0); assert.deepStrictEqual(r.stdout.toString().trim().split("\n"), ['{"t":110,"type":"stop","ran":10,"running":false,"held":["busy"]}',
    '{"t":120,"type":"go","ran":10,"running":true,"held":[]}', "timekeeper ran=10 held=- percent=100 last=120 count=2", "at 140 ran=30 running=yes held=-"]);
});
test("--help has the edge and every flag; --kinds has all five", function () {
  var h = cli(["--help"]).stdout.toString(); assert.ok(h.indexOf(T.EDGE) !== -1); ["--whose", "--slept", "--start", "--at", "--kinds"].forEach(function (f) { assert.ok(h.indexOf(f) !== -1, f); });
  var k = cli(["--kinds"]).stdout.toString().trim().split("\n"); assert.strictEqual(k.length, 5); assert.strictEqual(k[1], "shared: time two or more people are in together. Stopped by: agreed"); assert.ok(/nothing$/.test(k[3]));
});
test("a refused event exits 3, and so does a line that isn't JSON and a tick before the last", function () {
  var r = cli([], lines([ev(5, "beat"), ev(2, "beat")])); assert.strictEqual(r.status, 3); assert.ok(r.stdout.toString().indexOf("refused 1 tick-decrease") !== -1);
  assert.strictEqual(cli([], "nope\n").status, 3); assert.strictEqual(cli(["--at", "1"], lines([ev(5, "beat")])).status, 3);
});
test("a bad flag, a missing value, a part number and an unknown kind each exit 2 and say why", function () {
  [["--who"], ["--at"], ["--slept", "1.5"], ["--whose", "mine"], ["--slept", "0"]].forEach(function (a) { var r = cli(a); assert.strictEqual(r.status, 2, a.join(" ")); assert.ok(r.stderr.toString().length > 20); });
});
test("a long fold passes a pipe whole", function () {
  var log = []; for (var i = 0; i < 3000; i++) log.push(ev(i, "beat"));
  var out = child.spawnSync("sh", ["-c", "node \"" + FILE + "\" | cat"], { input: lines(log), maxBuffer: 1 << 26 }).stdout.toString();
  assert.ok(out.length > 65536); assert.strictEqual(out.trim().split("\n").length, 3001);
  assert.ok(!/process\.exit\(/.test(fs.readFileSync(FILE, "utf8")), "it sets process.exitCode, never process.exit()");
});
test("in a browser it's window.ForestGifts.timekeeper, beside whatever Gifts are there, and leaves no other name behind", function () {
  var win = { ForestGifts: { lull: 1 } }, before; before = new Function("window", "module", "require", "process", fs.readFileSync(FILE, "utf8").replace(/^#!.*/, "")); before(win, undefined, undefined, undefined);
  assert.strictEqual(win.ForestGifts.lull, 1); assert.strictEqual(win.ForestGifts.timekeeper.runs("person", ["away"]), false); assert.deepStrictEqual(Object.keys(win), ["ForestGifts"]);
});
test("it reads no clock, sets no timer and imports nothing", function () {
  var code = fs.readFileSync(FILE, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  [/Date\b/, /performance/, /setTimeout|setInterval|requestAnimationFrame/, /require\(/, /import\s/, /fetch|XMLHttp/, /Math\.random/].forEach(function (r) { assert.ok(!r.test(code), String(r)); });
});

test("the README's example does what it says", function () {
  var code = /```js\n([\s\S]*?)```/.exec(fs.readFileSync(path.join(__dirname, "README.md"), "utf8"))[1], seen = [];
  code = code.replace(/^(T\.r[^;]*;)\s*\/\/ (.*)$/gm, function (m, call, says) { return "seen.push([" + call.slice(0, -1) + ", " + JSON.stringify(says) + "]);"; });
  new Function("require", "seen", code)(function () { return T; }, seen);
  assert.strictEqual(seen.length, 2); assert.deepStrictEqual(seen[0][0], new Function("return (" + seen[0][1] + ")")()); assert.strictEqual(seen[1][0], /^true/.test(seen[1][1]));
});

process.stdout.write("timekeeper battery: " + passed + " passed, " + failed + " failed\n");
process.exitCode = failed ? 1 : 0;
