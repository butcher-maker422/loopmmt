#!/usr/bin/env node
/* SPDX-License-Identifier: MIT */
/* test_cosine-fold.js — external battery for the cosine-fold gift.
 *
 *   node test_cosine-fold.js   ->  exit 0 GREEN / non-zero RED
 *
 * Each test's name is the behaviour sentence. Proves: the self-check holds and refuses
 * the chalkboard form; forward/inverse round-trip at several N; the transform conserves
 * energy; a constant row puts everything in the first coefficient; agreement with an
 * INDEPENDENT method (the real part of a 2N-point Fourier sum over the mirrored row — a
 * different derivation than the direct cosine sum); determinism; and numeric-honesty
 * errors on bad input.
 */
"use strict";
/* The battery tests the cosine-fold.js beside it, loaded by a fixed path: no environment variable chooses the
   code under test. The known-bad list plants each mutant AS that file in a sandbox copy and sets
   COSINE_FOLD_MUTANT=1, which only lets the sabotage tests below skip when the mutant already changed their needle. */
var BUILD = require("path").join(__dirname, "cosine-fold.js");
var m = require("./cosine-fold.js");
var MUTANT = process.env.COSINE_FOLD_MUTANT === "1";

var pass = 0, fail = 0;
function ok(name, cond) { if (cond) pass++; else { fail++; console.error("  RED  " + name); } }
function throwsCode(name, fn, code) { try { fn(); fail++; console.error("  RED  " + name + " (did not throw)"); } catch (e) { ok(name, e.code === code); } }
function jsonl(v) { return v.map(function (x) { return JSON.stringify(x); }).join("\n"); }
function close(a, b, tol) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > tol) return false; return true; }
function energy(v) { return v.reduce(function (s, x) { return s + x * x; }, 0); }

/* Independent oracle: DCT-II from the 2N-point Fourier sum of the mirrored row.
   sum_{n<2N} y[n] e^{-2 pi i u n / 2N} = e^{i pi u / 2N} * 2 * sum_i f(i) cos(pi u (2i+1) / 2N),  y = f ++ reverse(f). */
function oracle(f) {
  var N = f.length, y = f.concat(f.slice().reverse()), out = [];
  for (var u = 0; u < N; u++) {
    var re = 0, im = 0;
    for (var n = 0; n < 2 * N; n++) { var t = -2 * Math.PI * u * n / (2 * N); re += y[n] * Math.cos(t); im += y[n] * Math.sin(t); }
    var c = Math.cos(-Math.PI * u / (2 * N)), s = Math.sin(-Math.PI * u / (2 * N));
    var raw = (re * c - im * s) / 2;
    out.push(Math.sqrt(2 / N) * (u === 0 ? Math.SQRT1_2 : 1) * raw);
  }
  return out;
}

process.on("uncaughtException", function (e) { console.error("  RED  the battery could not finish: " + e.message); console.log("RED  " + pass + " passed, " + (fail + 1) + " failed"); process.exit(1); });
var chk = m.selfCheck();
ok("the self-check passes on a correct build", chk.ok === true);
ok("the correct matrix is orthonormal to 1e-9", chk.orthonormal < 1e-9);
ok("the chalkboard form (normaliser on the sample index) is refused as not orthonormal", chk.known_bad_orthonormal > 0.5);
ok("the chalkboard form's error at N=8 is 0.875", Math.abs(m.gramError(m.matrix(8, "i")) - 0.875) < 1e-9);
ok("the known row puts 98.9% of its energy in the first coefficient", Math.abs(chk.first_coefficient_share - 0.9890) < 0.0005);

[1, 2, 3, 8, 16, 31, 64].forEach(function (N) {
  var f = []; for (var i = 0; i < N; i++) f.push(Math.sin(i * 1.7) * 10 + i * 0.5 - 3);
  var F = m.fold(jsonl(f)).values, back = m.fold(jsonl(F), { inverse: true }).values;
  ok("forward then inverse returns the row at N=" + N, close(f, back, 1e-9));
  ok("the transform conserves energy at N=" + N, Math.abs(energy(f) - energy(F)) < 1e-6 * Math.max(1, energy(f)));
  ok("the direct sum agrees with the mirrored-Fourier oracle at N=" + N, close(F, oracle(f), 1e-9));
});

var flat = m.fold(jsonl([5, 5, 5, 5, 5, 5, 5, 5])).values;
ok("a constant row lands entirely in the first coefficient", Math.abs(flat[0] - 5 * Math.sqrt(8)) < 1e-9 && flat.slice(1).every(function (x) { return Math.abs(x) < 1e-9; }));
ok("the same input gives byte-identical output twice", JSON.stringify(m.fold("1\n2\n3\n4").values) === JSON.stringify(m.fold("1\n2\n3\n4").values));
ok("blank lines are ignored", m.fold("1\n\n2\n").n === 2);
throwsCode("a non-numeric line is an input error", function () { m.fold("1\nx\n"); }, 2);
throwsCode("a string that looks like a number is an input error", function () { m.fold('"3"\n'); }, 2);
throwsCode("empty input is an input error", function () { m.fold("\n\n"); }, 2);

/* Added S17.2236 (the instance read before the Plumb): three defects of the Rough In, each red first. */
throwsCode("a sum that overflows is an input error, never a null line", function () { m.fold("1.7e308\n1.7e308\n1.7e308\n1.7e308\n"); }, 2);
(function () {
  var big = [1e15, 3e15, 7.5e15, 2e15], F = m.fold(jsonl(big)).values, back = m.fold(jsonl(F), { inverse: true }).values;
  ok("large values come back to within 1e-9 of their own size", close(big, back, 1e-9 * 7.5e15));
})();
(function () {
  var cp = require("child_process");
  var r = cp.spawnSync(process.execPath, ["-e", "var m=require(" + JSON.stringify(BUILD) + ");var a=[];for(var i=0;i<6000;i++)a.push(Math.sin(i/7)*100);m.forward(a);process.stdout.write(String(process.resourceUsage().maxRSS))"], { encoding: "utf8" });
  ok("a 6,000-sample row is folded without holding a 6,000 by 6,000 table (peak memory under 200 MB)", r.status === 0 && Number(r.stdout) < 200 * 1024);
})();
ok("the self-check reads the sums that ship, and they agree with the matrix form", chk.direct_vs_matrix !== undefined && chk.direct_vs_matrix < 1e-12);

/* Added S17.2236 after the adversarial contract read (two briefed readers who wrote none of this). */
(function () {
  var cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cosine-fold-test-"));
  function cli(args, input, opts) { return cp.spawnSync(process.execPath, [BUILD].concat(args), Object.assign({ input: input, encoding: "utf8" }, opts || {})); }
  function sh(cmd) { return cp.spawnSync("bash", ["-c", cmd], { encoding: "utf8" }); }
  var row = "52\n55\n61\n66\n", good = path.join(tmp, "good.txt"); fs.writeFileSync(good, row);
  var viaStdin = cli([], row), viaFile = cli([good]);
  ok("a FILE argument gives the same bytes as stdin", viaFile.status === 0 && viaFile.stdout === viaStdin.stdout && viaStdin.stdout.split("\n").length === 5);
  ok("CRLF line ends are read as the same numbers", cli([], row.replace(/\n/g, "\r\n")).stdout === viaStdin.stdout);
  ok("a missing file exits 2 with one line on stderr and nothing on stdout", (function (r) { return r.status === 2 && r.stdout === "" && r.stderr.trim().split("\n").length === 1; })(cli([path.join(tmp, "nope.txt")])));
  ok("a directory exits 2", cli([tmp]).status === 2);
  ok("two FILE arguments exit 2", cli([good, good]).status === 2);
  ok("an unknown option exits 2 and is named as an option, not as a file", (function (r) { return r.status === 2 && /unknown option/.test(r.stderr); })(cli(["--bogus"])));
  ok("--check with anything else on the line exits 2", cli(["--check", good]).status === 2 && cli(["--bogus", "--check"]).status === 2);
  ok("--help exits 0 and names every option", (function (r) { return r.status === 0 && /--inverse/.test(r.stdout) && /--check/.test(r.stdout); })(cli(["--help"])));
  ok("after -- a name that starts with a dash is read as a file", (function () { var f = path.join(tmp, "--inverse"); fs.writeFileSync(f, row); var r = cli(["--", "--inverse"], undefined, { cwd: tmp }); return r.status === 0 && r.stdout === viaStdin.stdout; })());
  var q = JSON.stringify(process.execPath) + " " + JSON.stringify(BUILD);
  var big = path.join(tmp, "big.txt"), a = []; for (var i = 0; i < 4500; i++) a.push(i % 97); fs.writeFileSync(big, a.join("\n") + "\n");
  var ep = sh(q + " " + JSON.stringify(big) + " 2>" + JSON.stringify(path.join(tmp, "err.txt")) + " | head -1 >/dev/null; echo ${PIPESTATUS[0]}");
  ok("a reader that closes early ends the run quietly with exit 0 and no stack trace", ep.stdout.trim() === "0" && fs.readFileSync(path.join(tmp, "err.txt"), "utf8") === "");
  var full = sh(q + " " + JSON.stringify(good) + " > /dev/full 2>" + JSON.stringify(path.join(tmp, "err2.txt")) + "; echo $?");
  ok("an output that cannot be written exits 2 with one line and no stack trace", full.stdout.trim() === "2" && fs.readFileSync(path.join(tmp, "err2.txt"), "utf8").trim().split("\n").length === 1);
  /* A build whose forward sum is wrong (the chalkboard form), table untouched: the self-check must read the sums that ship. */
  var src = fs.readFileSync(BUILD, "utf8"), needle = "acc += (s * lam(u) * Math.cos(Math.PI * ((u * (2 * i + 1)) % (4 * N)) / (2 * N))) * samples[i];";
  if (src.split(needle).length === 2) {
    var bad = path.join(tmp, "bad-cosine-fold.js"); fs.writeFileSync(bad, src.replace(needle, needle.replace("lam(u)", "lam(i)")));
    function badcli(args, input) { return cp.spawnSync(process.execPath, [bad].concat(args), { input: input, encoding: "utf8" }); }
    ok("a build with a wrong forward sum fails --check with exit 3", badcli(["--check"], "").status === 3);
    ok("a build that fails its self-check transforms nothing: exit 3, empty stdout", (function (r) { return r.status === 3 && r.stdout === ""; })(badcli([], row)));
    var viaApi = cp.spawnSync(process.execPath, ["-e", "var m=require(" + JSON.stringify(bad) + ");try{m.forward([1,2,3]);process.stdout.write('returned')}catch(e){process.stdout.write('code'+e.code)}"], { encoding: "utf8" });
    ok("a build that fails its self-check refuses through the module too, with code 3", viaApi.stdout === "code3");
  } else ok("the build under test carries the forward sum this test sabotages (skipped only on a planted mutant, COSINE_FOLD_MUTANT=1)", MUTANT);
  fs.rmSync(tmp, { recursive: true, force: true });
})();
/* After the numeric read: values, not only memory, at sizes and signs the small rows never reach. */
[300, 1500].forEach(function (N) {
  var f = []; for (var i = 0; i < N; i++) f.push(((i * 7919) % 2001 - 1000) * (i % 3 === 0 ? 1e6 : 1e-3));   /* both signs, nine orders of magnitude */
  var top = 1e9, F = m.forward(f), O = oracle(f);
  ok("the direct sum agrees with the mirrored-Fourier oracle at N=" + N + " on a mixed-sign, mixed-size row", close(F, O, 1e-9 * top));
  ok("the inverse returns the row from the oracle's coefficients at N=" + N, close(m.inverse(O), f, 1e-9 * top));
});
(function () {
  var N = 5000, f = []; for (var i = 0; i < N; i++) f.push(i % 2 ? -1 : 1);
  var F = m.forward(f), back = m.inverse(F), e = F.reduce(function (s, x) { return s + x * x; }, 0);
  ok("5,000 alternating samples keep their energy and come back to 1e-9", Math.abs(e - N) < 1e-6 * N && close(back, f, 1e-9));
  var spike = []; for (i = 0; i < N; i++) spike.push(i === N - 1 ? 1 : 0);
  ok("a spike in the last of 5,000 samples reaches every coefficient with the right size", Math.abs(m.forward(spike)[N - 1] - Math.sqrt(2 / N) * Math.cos(Math.PI * (N - 1) * (2 * N - 1) / (2 * N))) < 1e-12);
})();
throwsCode("the exported forward refuses a string", function () { m.forward("abc"); }, 2);
throwsCode("the exported forward refuses an array holding a non-number", function () { m.forward([1, "2", 3]); }, 2);
throwsCode("the exported forward refuses a sparse array", function () { var a = [1, 2]; a[5] = 3; m.forward(a); }, 2);
throwsCode("the exported forward refuses an empty array", function () { m.forward([]); }, 2);
throwsCode("the exported forward refuses a sum that overflows", function () { m.forward([1.7e308, 1.7e308, 1.7e308, 1.7e308]); }, 2);
throwsCode("the exported inverse refuses NaN", function () { m.inverse([1, NaN]); }, 2);
ok("a bad line is named by its line number in the file, blank lines counted", (function () { try { m.fold('1\n\n"3"\n'); return false; } catch (e) { return e.code === 2 && /line 3/.test(e.message); } })());
throwsCode("fold refuses a non-string with an input error", function () { m.fold(42); }, 2);
ok("changing the exported known row does not disturb the self-check", (function () { try { m.KNOWN_ROW[0] = 999; } catch (e) {} return m.selfCheck().ok === true && m.fold("1\n2\n").n === 2; })());
ok("only inverse:true selects the inverse", JSON.stringify(m.fold("1\n2\n3\n", { inverse: "no" }).values) === JSON.stringify(m.fold("1\n2\n3\n").values));

/* Added after the Red Team's read (eight readers who wrote none of this). */
(function () {
  /* RT-1, RT-4, RT-10: a regular file is a door too. Node reports a write that only partly fit as a success. */
  var cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cosine-fold-file-"));
  function sh(cmd) { return cp.spawnSync("bash", ["-c", cmd], { encoding: "utf8", cwd: tmp }); }
  var q = JSON.stringify(process.execPath) + " " + JSON.stringify(BUILD);
  var a = []; for (var i = 1; i <= 3000; i++) a.push(i); fs.writeFileSync(path.join(tmp, "in.txt"), a.join("\n") + "\n");
  var viaPipe = sh(q + " in.txt").stdout;
  ok("a row written to a regular file is the same bytes as the row written to a pipe", sh(q + " in.txt > whole.txt; echo $?").stdout.trim() === "0" && fs.readFileSync(path.join(tmp, "whole.txt"), "utf8") === viaPipe && viaPipe.length > 50000);
  var capped = sh("ulimit -f 8; " + q + " in.txt > capped.txt 2> capped.err; echo $?");
  ok("an output file that takes only part of the row is exit 2 with one line on stderr, never exit 0", capped.stdout.trim() === "2" && fs.readFileSync(path.join(tmp, "capped.err"), "utf8").trim().split("\n").length === 1 && /nothing was kept/.test(fs.readFileSync(path.join(tmp, "capped.err"), "utf8")));
  ok("an output file that takes only part of the row is left empty, not holding a cut row", fs.statSync(path.join(tmp, "capped.txt")).size === 0);
  fs.writeFileSync(path.join(tmp, "log.txt"), "yesterday\n");
  var app = sh("ulimit -f 8; " + q + " in.txt >> log.txt 2> app.err; echo $?");
  ok("appending a row that does not fit leaves what the file already held, and is exit 2", app.stdout.trim() === "2" && fs.readFileSync(path.join(tmp, "log.txt"), "utf8") === "yesterday\n");
  fs.writeFileSync(path.join(tmp, "log2.txt"), "yesterday\n");
  ok("appending a row that fits keeps what the file held and adds the whole row", sh(q + " in.txt >> log2.txt; echo $?").stdout.trim() === "0" && fs.readFileSync(path.join(tmp, "log2.txt"), "utf8") === "yesterday\n" + viaPipe);
  /* RT-5: a failed --check must never read as success, even when its reader has already gone. */
  var src = fs.readFileSync(BUILD, "utf8"), fwd = /acc \+= \(s \* lam\(u\) \* (Math\.cos\([^;]*?\))\) \* samples\[i\];/.exec(src);
  if (fwd) {
    function mutant(name, text) { var p = path.join(tmp, name); fs.writeFileSync(p, text); return p; }
    function check(p) { return cp.spawnSync(process.execPath, [p, "--check"], { encoding: "utf8" }).status; }
    var chalk = mutant("chalk.js", src.replace(fwd[0], fwd[0].replace("lam(u)", "lam(i)")));
    ok("a failed --check is exit 3 even when its reader closed before it wrote", sh(JSON.stringify(process.execPath) + " " + JSON.stringify(chalk) + " --check | { exec <&-; sleep 0.3; }; echo ${PIPESTATUS[0]}").stdout.trim() === "3");
    /* RT-3, RT-12: the self-check carries the worked answers for its row, and a row with negative numbers in it. */
    var absBuild = mutant("abs.js", src.replace(fwd[0], fwd[0].replace("* samples[i];", "* Math.abs(samples[i]);")));
    ok("a build that takes the absolute value of each sample fails --check with exit 3", check(absBuild) === 3);
    var negBuild = mutant("neg.js", src.split("(s * lam(u) * Math.cos(").join("(-s * lam(u) * Math.cos(").replace("row.push(s * lam(", "row.push(-s * lam("));
    ok("a build that negates every term, in the sums and in the matrix, fails --check with exit 3", negBuild && src.indexOf("row.push(s * lam(") > 0 && check(negBuild) === 3);
    var ivBuild = mutant("dct4.js", src.split("* u * (2 * i + 1)").join("* (u + 0.5) * (2 * i + 1)").split("u * (2 * i + 1)) %").join("(u + 0.5) * (2 * i + 1)) %").replace("function lam(k) { return k === 0 ? Math.SQRT1_2 : 1; }", "function lam(k) { return 1; }"));
    ok("a build that is the type-IV transform (half-step on both indexes), orthonormal and self-undoing, fails --check with exit 3", ivBuild && check(ivBuild) === 3);
  } else ok("the build under test carries the forward sum these tests sabotage (skipped only on a planted mutant, COSINE_FOLD_MUTANT=1)", MUTANT);
  fs.rmSync(tmp, { recursive: true, force: true });
})();
ok("the self-check reads the worked answers for its row and a row with negative numbers", chk.worked_answers !== undefined && chk.worked_answers < 1e-9 && chk.signed_row !== undefined && chk.signed_row < 1e-9);
(function () {
  /* RT-2, RT-7: the worst row, not a row somebody happened to try. Forward-then-inverse is one fixed matrix M; its
     column j is inverse(forward(unit j)), exactly what the doors compute. For values up to 1 the largest error any
     row can show on sample i is the sum over j of |M[i][j] - (i == j)|. Before the phase was reduced modulo 4N this
     was 1.2e-12 at N=400 and grew to 8.9e-10 at 50,000; reduced, it stays near 3e-14. */
  var N = 400, rowSum = new Float64Array(N);
  for (var j = 0; j < N; j++) {
    var e = new Array(N).fill(0); e[j] = 1;
    var col = m.inverse(m.forward(e));
    for (var i = 0; i < N; i++) rowSum[i] += Math.abs(col[i] - (i === j ? 1 : 0));
  }
  var worst = 0; for (var k = 0; k < N; k++) worst = Math.max(worst, rowSum[k]);
  ok("no row of 400 values up to 1 can come back wrong by more than 2e-13 on any sample (the worst row, computed, not sampled)", worst < 2e-13);
})();
ok("a typed array is refused with a message that says to pass a plain Array", (function () { try { m.forward(new Float64Array([1, 2, 3])); return false; } catch (e) { return e.code === 2 && /plain Array/.test(e.message); } })());

console.log((fail === 0 ? "GREEN" : "RED") + "  " + pass + " passed, " + fail + " failed");
process.exit(fail === 0 ? 0 : 1);
