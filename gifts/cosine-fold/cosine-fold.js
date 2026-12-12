#!/usr/bin/env node
/* SPDX-License-Identifier: MIT */
/**
 * cosine-fold — the discrete cosine transform (type II) and its inverse, as a fold that
 * refuses to run if it gets its own worked example wrong or cannot undo itself.
 *
 * WHAT
 *   Reads N numbers, one JSON number per line (JSON Lines), and writes N numbers in the
 *   same shape: the orthonormal DCT-II coefficients
 *       F(u) = sqrt(2/N) * L(u) * sum_{i=0}^{N-1} f(i) * cos( pi*u*(2i+1) / (2N) )
 *       L(0) = 1/sqrt(2),  L(u>0) = 1
 *   With --inverse it reads coefficients and writes the samples back (DCT-III with the
 *   same normalisation: the transpose of the forward matrix). The gift is closed under
 *   its own I/O:   cosine-fold < x | cosine-fold --inverse   ==   x
 *   to within 1e-9 of the largest input's size (1e-9 absolute for inputs up to 1).
 *
 * WHY IT CHECKS ITSELF
 *   The normalising factor L belongs on u, the coefficient index. A widely copied
 *   chalkboard form puts it on i, the sample index. That form looks right, produces
 *   numbers, and does not invert (max |C*C^T - I| = 0.875 at N=8). So once, when this
 *   file loads (as a command or through require), before anything is transformed, it
 *   proves six things, the first four on the chalkboard's 8-sample row:
 *     1. the sums it ships equal the matrix it is checked by     (same arithmetic)
 *     2. that matrix times its transpose is the identity         (orthonormal)
 *     3. forward then inverse returns the row                    (round trip)
 *     4. the energy is the same on both sides                    (Parseval)
 *     5. that row, and a second row with negative numbers in it, come out to answers
 *        worked apart from this file                             (the answer column)
 *     6. the second row comes back from its own coefficients     (signs survive)
 *   and one negative: the chalkboard form (L on i) FAILS check 2. If the known-bad ever
 *   passes, the check itself has gone blunt, and that is also a refusal.
 *   Checks 1 to 4 alone pass a transform with every term negated, and one that drops
 *   the sign of each sample; 5 and 6 are there for those.
 *   After a failed self-check every door refuses: the command exits 3 and writes
 *   nothing (--check prints the failed reading and exits 3); fold(), forward() and
 *   inverse() throw with err.code 3.
 *
 * USAGE
 *   node cosine-fold.js [--inverse] [--] [FILE]   # stdin if FILE is absent or -
 *   node cosine-fold.js --check                   # print the self-check reading
 *   node cosine-fold.js --help | -h
 *   printf '%s\n' 52 55 61 66 70 61 64 73 | node cosine-fold.js
 *
 * EXIT CODES
 *   0  success (also when the reader of the output has gone away; a failed --check
 *      keeps its 3 even then)
 *   2  input error: a line that is not a finite JSON number; empty input; a missing
 *      file or a directory; an unknown option; input too large to read; values so
 *      large that a sum overflows; an output that cannot be written. Nothing is written.
 *   3  self-check failed: nothing was transformed
 *
 * LIMITS, STATED
 *   Round trip: to within 1e-9 of the largest input's size, for rows of up to 50,000
 *     numbers whose largest value is between 1e-290 and 1e308/(1.5*N) in size. This is
 *     measured, not proven: on the rows built to be the worst case for the first and
 *     for the last of 50,000 samples the error was 1.9e-12. The whole-number phase
 *     u(2i+1) is reduced modulo 4N before the cosine is taken (exact for rows of up to
 *     67 million numbers); without that the same rows measured 8.9e-10. Longer rows
 *     are not measured; the error grows about in step with N. Below the size range the
 *     error is a few of the smallest representable steps; above it a sum can overflow
 *     in one direction and not the other, and that run is refused (exit 2), never wrong.
 *   Time: grows with the square of N (about 1.5 s at N=10,000, 6 s at N=20,000 on one
 *     core; a million numbers would take hours). Memory grows only with N.
 *   Output is written all at once or not at all. Into a regular file the bytes are
 *     counted: if only part of the row fits (a full disk, a size limit) the part is
 *     taken back out and the run exits 2. It is left in place, still with exit 2, only
 *     if the file did not grow by exactly what this run wrote (it was being written
 *     somewhere other than its end, or another writer added to it). -0 is written as 0.
 *
 * No dependencies. Pure: same bytes in, same bytes out. The direct sum is the
 * definition, and this gift is the definition made runnable, not a fast path.
 */
"use strict";

var TOL = 1e-9;
var KNOWN_ROW = Object.freeze([52, 55, 61, 66, 70, 61, 64, 73]);
/* The answer column. Worked apart from this file (a correctly rounded sum over another maths library's cosine)
   and written to twelve decimal places. KNOWN_ROW has no negative number in it, so a second row does. */
var KNOWN_ANSWERS = Object.freeze([177.483802077823, -14.430039343628, -5.655362577360, -6.741384014065, 7.071067811865, -3.082892909496, -0.718939579241, 2.413188228225]);
var SIGNED_ROW = Object.freeze([3, -1, 4, -1, -5, 9, -2]);
var SIGNED_ANSWERS = Object.freeze([2.645751311065, 0.513824911754, 2.300919457045, -0.281349333577, -3.935015660935, 10.131970514789, -2.494277731206]);

function lam(k) { return k === 0 ? Math.SQRT1_2 : 1; }

/* The forward matrix C[u][i]. `where` is "u" (correct) or "i" (the chalkboard form). */
function matrix(N, where) {
  var C = [], s = Math.sqrt(2 / N);
  for (var u = 0; u < N; u++) {
    var row = [];
    for (var i = 0; i < N; i++) {
      row.push(s * lam(where === "i" ? i : u) * Math.cos(Math.PI * ((u * (2 * i + 1)) % (4 * N)) / (2 * N)));
    }
    C.push(row);
  }
  return C;
}

function apply(C, v, transpose) {
  var N = v.length, out = [];
  for (var a = 0; a < N; a++) {
    var acc = 0;
    for (var b = 0; b < N; b++) acc += (transpose ? C[b][a] : C[a][b]) * v[b];
    out.push(acc);
  }
  return out;
}

function gramError(C) {
  var N = C.length, worst = 0;
  for (var a = 0; a < N; a++) for (var b = 0; b < N; b++) {
    var acc = 0;
    for (var k = 0; k < N; k++) acc += C[a][k] * C[b][k];
    worst = Math.max(worst, Math.abs(acc - (a === b ? 1 : 0)));
  }
  return worst;
}

function energy(v) { var e = 0; for (var i = 0; i < v.length; i++) e += v[i] * v[i]; return e; }
function maxDiff(a, b) { var w = 0; for (var i = 0; i < a.length; i++) w = Math.max(w, Math.abs(a[i] - b[i])); return w; }

/* The self-check. Pure; returns a reading, never throws. */
function selfCheck() {
  var ROW = KNOWN_ROW.slice(), N = ROW.length, C = matrix(N, "u"), B = matrix(N, "i");
  var F = rawForward(ROW), back = rawInverse(F);            /* the sums that ship, not the table */
  var S = SIGNED_ROW.slice(), FS = rawForward(S);
  var r = {
    direct_vs_matrix: Math.max(maxDiff(F, apply(C, ROW, false)), maxDiff(back, apply(C, F, true))),
    orthonormal: gramError(C),
    round_trip: maxDiff(ROW, back),
    parseval: Math.abs(energy(ROW) - energy(F)),
    known_bad_orthonormal: gramError(B),
    worked_answers: Math.max(maxDiff(F, KNOWN_ANSWERS), maxDiff(FS, SIGNED_ANSWERS)),
    signed_row: maxDiff(S, rawInverse(FS)),
    first_coefficient_share: (F[0] * F[0]) / energy(F)
  };
  r.ok = r.direct_vs_matrix < 1e-12 && r.orthonormal < TOL && r.round_trip < TOL && r.parseval < 1e-6 && r.known_bad_orthonormal > 0.5 &&
    r.worked_answers < TOL && r.signed_row < TOL;
  r.why = r.ok ? "the worked rows come out right, the transform undoes itself, and the chalkboard form does not" :
    (r.known_bad_orthonormal <= 0.5 ? "the known-bad passed: the check has gone blunt" :
      (r.direct_vs_matrix >= 1e-12 ? "the sums that ship disagree with the matrix they are checked by" :
        (!(r.worked_answers < TOL) ? "the worked rows do not come out to their known answers" : "the transform does not undo itself")));
  return r;
}

/* The sums that ship. Each term is formed exactly as matrix() forms it, so the result is
   the matrix product bit for bit, but no N-by-N table is held: memory is O(N). */
function rawForward(samples) {
  var N = samples.length, s = Math.sqrt(2 / N), out = [];
  for (var u = 0; u < N; u++) {
    var acc = 0;
    for (var i = 0; i < N; i++) acc += (s * lam(u) * Math.cos(Math.PI * ((u * (2 * i + 1)) % (4 * N)) / (2 * N))) * samples[i];
    out.push(acc);
  }
  return out;
}
function rawInverse(coeffs) {
  var N = coeffs.length, s = Math.sqrt(2 / N), out = [];
  for (var i = 0; i < N; i++) {
    var acc = 0;
    for (var u = 0; u < N; u++) acc += (s * lam(u) * Math.cos(Math.PI * ((u * (2 * i + 1)) % (4 * N)) / (2 * N))) * coeffs[u];
    out.push(acc);
  }
  return out;
}

function parse(text) {
  var out = [], lines = text.split(/\r?\n/);
  for (var i = 0; i < lines.length; i++) {
    var ln = lines[i].trim();
    if (ln === "") continue;
    var v;
    try { v = JSON.parse(ln); } catch (e) { throw new Error("line " + (i + 1) + " is not JSON"); }
    if (typeof v !== "number" || !isFinite(v)) throw new Error("line " + (i + 1) + " is not a finite number");
    out.push(v);
  }
  if (out.length === 0) throw new Error("no numbers in the input");
  return out;
}

/* The self-check runs ONCE, when this file loads, before anything is transformed by any
   door: the CLI, fold(), or the exported forward() and inverse(). */
var LOADED = selfCheck();

function refuse(code, message) { var e = new Error(message); e.code = code; return e; }

/* Every door goes through here: the load-time verdict, a row of finite numbers in, a row
   of finite numbers out. Throws err.code 3 (self-check) or 2 (input, or a sum overflowed). */
function transform(v, inv) {
  if (!LOADED.ok) throw refuse(3, "self-check failed: " + LOADED.why);
  if (!Array.isArray(v)) throw refuse(2, "the input is not a plain Array of numbers (a typed array: pass Array.from(it))");
  if (v.length === 0) throw refuse(2, "no numbers in the input");
  for (var i = 0; i < v.length; i++) {
    if (typeof v[i] !== "number" || !isFinite(v[i])) throw refuse(2, "value " + (i + 1) + " is not a finite number");
  }
  var out = inv ? rawInverse(v) : rawForward(v);
  for (var k = 0; k < out.length; k++) {
    if (!isFinite(out[k])) throw refuse(2, "the result is out of range: a sum overflowed at position " + (k + 1));
  }
  return out;
}
function forward(samples) { return transform(samples, false); }
function inverse(coeffs) { return transform(coeffs, true); }

/* The fold: text in, record out. Only `opts.inverse === true` picks the inverse. */
function fold(text, opts) {
  if (!LOADED.ok) throw refuse(3, "self-check failed: " + LOADED.why);
  if (typeof text !== "string") throw refuse(2, "the input is not text");
  var inv = !!opts && opts.inverse === true, v;
  try { v = parse(text); } catch (e) { e.code = 2; throw e; }
  return { n: v.length, direction: inv ? "inverse" : "forward", values: transform(v, inv) };
}

var USAGE = "usage: cosine-fold [--inverse] [--] [FILE]     transform FILE, or stdin when FILE is absent or -\n" +
            "       cosine-fold --check                    run the self-check and print its reading\n" +
            "       cosine-fold --help | -h\n" +
            "exit:  0 done · 2 input or output error · 3 self-check failed\n";

function main(argv) {
  var args = argv.slice(2), inv = false, file = null, check = false, help = false, literal = false;
  function die(code, msg) { process.stderr.write("cosine-fold: " + msg + "\n"); process.exit(code); }
  /* Output: one write, all or nothing. A reader that has gone away (EPIPE) is not an
     error: the run ends with the code it was about to return (0 for a row, 3 for a failed
     --check). Any other failure to write is exit 2 with one line, never a stack trace. */
  var pending = 0;
  function outFailed(e, kept) {
    if (e && e.code === "EPIPE") process.exit(pending);
    var what = kept === 0 ? ": nothing was kept" : (kept > 0 ? ": a partial file may remain" : "");
    try { process.stderr.write("cosine-fold: cannot write the whole output (" + (e && e.code || "error") + ")" + what + "\n"); } catch (x) {}
    process.exit(2);
  }
  process.stdout.on("error", outFailed);
  function emit(text, code) {
    pending = code || 0;
    var fs = require("fs"), st = null;
    try { st = fs.fstatSync(1); } catch (x) {}
    if (st && st.isFile()) {
      /* A regular file. When only part of a write fits (a full disk, a size limit), Node
         reports the part that fit as a success and drops the count. So the bytes are
         counted here, and a row that did not all fit is taken back out. */
      var buf = Buffer.from(text, "utf8"), off = 0;
      try {
        while (off < buf.length) {
          var n = fs.writeSync(1, buf, off, buf.length - off);
          if (!(n > 0)) { var short = new Error("short write"); short.code = "EIO"; throw short; }
          off += n;
        }
      } catch (e) {
        /* Take the part back only when the file grew by exactly what this run wrote: then
           the cut can remove nothing that was there before and nothing another writer added. */
        var kept = off;
        try { if (off > 0 && fs.fstatSync(1).size === st.size + off) { fs.ftruncateSync(1, st.size); kept = 0; } } catch (x) {}
        return outFailed(e, kept);
      }
      return process.exit(pending);
    }
    process.stdout.write(text, function (err) { if (err) return outFailed(err); process.exit(pending); });
  }
  for (var i = 0; i < args.length; i++) {
    var a = args[i];
    if (!literal && a === "--") literal = true;
    else if (!literal && a === "--inverse") inv = true;
    else if (!literal && a === "--check") check = true;
    else if (!literal && (a === "--help" || a === "-h")) help = true;
    else if (!literal && a !== "-" && a.charAt(0) === "-") return die(2, "unknown option: " + a);
    else if (file === null) file = a;
    else return die(2, "unexpected argument: " + a);
  }
  if ((check || help) && args.length !== 1) return die(2, (check ? "--check" : "--help") + " takes no other argument");
  if (help) return emit(USAGE);
  if (check) {
    return emit(JSON.stringify(LOADED) + "\n", LOADED.ok ? 0 : 3);
  }
  if (!LOADED.ok) return die(3, "self-check failed: " + LOADED.why);
  function run(text) {
    var rec;
    try { rec = fold(text, { inverse: inv }); }
    catch (e) { return die(e.code === 3 ? 3 : 2, e.message); }
    var out = "";
    for (var k = 0; k < rec.values.length; k++) out += JSON.stringify(rec.values[k]) + "\n";
    emit(out);
  }
  if (file === null || (!literal && file === "-")) {
    var chunks = [];
    process.stdin.on("error", function () { die(2, "cannot read the input"); });
    process.stdin.on("data", function (c) { chunks.push(c); });
    process.stdin.on("end", function () {
      var text;
      try { text = Buffer.concat(chunks).toString("utf8"); } catch (e) { return die(2, "the input is too large to read"); }
      run(text);
    });
  } else {
    var fs = require("fs"), text;
    try {
      if (fs.statSync(file).isDirectory()) return die(2, "is a directory: " + file);
    } catch (e) { return die(2, "cannot read file: " + file); }
    try { text = fs.readFileSync(file, "utf8"); }
    catch (e) { return die(2, (e && e.code === "ERR_STRING_TOO_LONG" ? "the input is too large to read: " : "cannot read file: ") + file); }
    run(text);
  }
}

module.exports = { fold: fold, forward: forward, inverse: inverse, selfCheck: selfCheck, matrix: matrix, gramError: gramError, KNOWN_ROW: KNOWN_ROW.slice() };

if (typeof require !== "undefined" && require.main === module) {
  main(process.argv);
}
