#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// mldsa65-verify — was this file signed by the holder of this key? ML-DSA-65 (FIPS 204), the signature made to stand up to a quantum computer,
// checked in plain JavaScript with nothing installed.
//
// Chrome can check one by itself. Safari, Firefox and Node 22 can't (December 2026), so a page or a script that meets such a signature there has to bring
// its own checker. This is one file you can read in a sitting.
//
//   node mldsa65-verify.js check KEY FILE SIGNATURE [--context TEXT]     exit 0 it holds · 3 it doesn't, or something handed in isn't what it should be ·
//                                                                         2 usage. One JSON line either way: {"ok":true} or {"law":"match","ok":false,"why":"..."}
//   node mldsa65-verify.js --help
//
//   KEY         the public key: its 1,952 bytes, or those in their SPKI wrapper (DER, as OpenSSL writes it), or either one as text, base64 or PEM
//   SIGNATURE   its 3,309 bytes, or those in base64
//   --context   the context it was signed for, if there was one: at most 255 bytes of UTF-8
//
// As a module, or in a page as globalThis.mldsa65Verify:
//   verify(key, message, signature, context?) -> true | false             bytes in, never throws
//   check({key, message, signature, context?}) -> {ok: true} | {ok: false, law, why}     the same, a key and a signature in any spelling above, and the reason
//
// The laws, in the order they are asked: `shape` (not bytes) · `key` · `signature` · `context` · `match` (everything is the right shape, and this key did not
// sign these bytes for this context).
//
// THE EDGE. mldsa65-verify says whether one ML-DSA-65 signature is one key's over one file's bytes and one context; it does NOT say whose key that is, make a key or a signature, or read ML-DSA-44, ML-DSA-87 or HashML-DSA, and it reads the whole file into memory.
//
// Pure functions of their inputs. No dependencies, no network, no clock, no randomness.
'use strict';

/* >>> gift-block mldsa65-verify · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* mldsa65-verify: was this signed by the holder of this ML-DSA-65 key? FIPS 204, Algorithms 3 and 8, in plain JavaScript, in Node or a browser.
   One name only, mldsa65:
       mldsa65.verify(publicKey, message, signature, ctx?)   -> true | false        Uint8Arrays (a Buffer is one). Never throws on bad input
       mldsa65.LEN                                           -> { key: 1952, sig: 3309 }
   It verifies and does nothing else, on purpose: every input to a verifier is public, so its timing can tell nobody anything, while signing and
   making keys handle secrets and belong to a constant-time library. It takes no private key and no seed. Pure ML-DSA only: a HashML-DSA signature is
   another thing and never verifies here. No imports, no BigInt, no clock, no randomness, no I/O; every product stays under 2^53. */
var mldsa65 = (function () {
  const Q = 8380417, N = 256, K = 6, L = 5, D = 13, TAU = 49, GAMMA1 = 1 << 19, GAMMA2 = (Q - 1) / 32, BETA = TAU * 4, OMEGA = 55, CTILDE = 48;
  const LEN = Object.freeze({ key: 32 + K * 320, sig: CTILDE + L * 640 + OMEGA + K });

  /* ---- SHAKE (FIPS 202). A lane is two 32-bit halves: s[2i] the low one, s[2i+1] the high. ---- */
  const RC = new Int32Array(48), ROT = new Uint8Array(25), TO = new Uint8Array(25);
  (function () {
    let r = 1; const bit = () => { const b = r & 1; r = r & 0x80 ? (r << 1) ^ 0x171 : r << 1; return b; };
    for (let i = 0; i < 24; i++) for (let j = 0; j < 7; j++) if (bit()) { const at = (1 << j) - 1; RC[2 * i + (at >> 5)] |= 1 << (at & 31); }
    let x = 1, y = 0; for (let t = 0; t < 24; t++) { ROT[x + 5 * y] = ((t + 1) * (t + 2) / 2) % 64; const n = (2 * x + 3 * y) % 5; x = y; y = n; }
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) TO[a + 5 * b] = b + 5 * ((2 * a + 3 * b) % 5);
  })();
  const c = new Int32Array(10), b = new Int32Array(50);
  function keccak(s) {
    for (let round = 0; round < 24; round++) {
      for (let x = 0; x < 10; x++) c[x] = s[x] ^ s[x + 10] ^ s[x + 20] ^ s[x + 30] ^ s[x + 40];
      for (let x = 0; x < 5; x++) {
        const l = c[2 * ((x + 1) % 5)], h = c[2 * ((x + 1) % 5) + 1], dl = c[2 * ((x + 4) % 5)] ^ (l << 1 | h >>> 31), dh = c[2 * ((x + 4) % 5) + 1] ^ (h << 1 | l >>> 31);
        for (let y = 0; y < 50; y += 10) { s[2 * x + y] ^= dl; s[2 * x + y + 1] ^= dh; }
      }
      for (let i = 0; i < 25; i++) {
        let l = s[2 * i], h = s[2 * i + 1], n = ROT[i]; if (n >= 32) { const t = l; l = h; h = t; n -= 32; }
        const to = 2 * TO[i]; b[to] = n ? l << n | h >>> (32 - n) : l; b[to + 1] = n ? h << n | l >>> (32 - n) : h;
      }
      for (let y = 0; y < 50; y += 10) for (let x = 0; x < 10; x += 2) {
        const p = y + (x + 2) % 10, q = y + (x + 4) % 10; s[y + x] = b[y + x] ^ (~b[p] & b[q]); s[y + x + 1] = b[y + x + 1] ^ (~b[p + 1] & b[q + 1]);
      }
      s[0] ^= RC[2 * round]; s[1] ^= RC[2 * round + 1];
    }
  }
  /** `size` bytes of SHAKE over PARTS, one after another. RATE 168 is SHAKE128, 136 is SHAKE256. */
  function shake(rate, parts, size) {
    const s = new Int32Array(50), out = new Uint8Array(size); let at = 0;
    const put = (v) => { s[at >> 2] ^= v << 8 * (at & 3); };
    for (const p of parts) for (let i = 0; i < p.length; i++) { put(p[i]); if (++at === rate) { keccak(s); at = 0; } }
    put(0x1f); at = rate - 1; put(0x80); keccak(s);
    for (let i = 0, from = 0; i < size; i++, from++) { if (from === rate) { keccak(s); from = 0; } out[i] = s[from >> 2] >>> 8 * (from & 3); }
    return out;
  }
  const shake128 = (parts, size) => shake(168, parts, size), shake256 = (parts, size) => shake(136, parts, size);

  /* ---- the ring ---- */
  const power = (x, n) => { let y = 1; for (; n; n = Math.floor(n / 2)) { if (n % 2) y = y * x % Q; x = x * x % Q; } return y; };
  const ZETAS = Array.from({ length: N }, (_, k) => { let r = 0; for (let i = 0; i < 8; i++) r |= (k >> i & 1) << (7 - i); return power(1753, r); }), N_INV = power(N, Q - 2);
  /** Algorithm 41. In place. */
  function ntt(w) {
    for (let m = 0, length = 128; length >= 1; length >>= 1) for (let start = 0; start < N; start += 2 * length) {
      const z = ZETAS[++m]; for (let j = start; j < start + length; j++) { const t = z * w[j + length] % Q, x = w[j]; w[j + length] = x < t ? x - t + Q : x - t; w[j] = x + t >= Q ? x + t - Q : x + t; }
    }
    return w;
  }
  /** Algorithm 42. In place. */
  function invNtt(w) {
    for (let m = N, length = 1; length < N; length <<= 1) for (let start = 0; start < N; start += 2 * length) {
      const z = Q - ZETAS[--m]; for (let j = start; j < start + length; j++) { const t = w[j], u = w[j + length]; w[j] = t + u >= Q ? t + u - Q : t + u; w[j + length] = z * (t < u ? t - u + Q : t - u) % Q; }
    }
    for (let i = 0; i < N; i++) w[i] = w[i] * N_INV % Q;
    return w;
  }
  /** Algorithm 30: 256 coefficients below Q from SHAKE128. A short draw is drawn longer; `size` is the first (a multiple of 3), and only a test gives another. */
  function rejNttPoly(seed, size = 168 * 5) {
    for (;; size *= 2) {
      const buf = shake128([seed], size), out = new Int32Array(N); let n = 0;
      for (let i = 0; i + 2 < size && n < N; i += 3) { const v = buf[i] | buf[i + 1] << 8 | (buf[i + 2] & 0x7f) << 16; if (v < Q) out[n++] = v; }
      if (n === N) return out;
    }
  }
  /** Algorithm 29: TAU coefficients of 1 or -1 and the rest 0. `size` as in rejNttPoly. */
  function sampleInBall(ctilde, size = 136 * 2) {
    for (;; size *= 2) {
      const buf = shake256([ctilde], size), out = new Int32Array(N); let at = 8, i = N - TAU;
      for (let k = 0; i < N && at < size; at++) { const j = buf[at]; if (j > i) continue; out[i] = out[j]; out[j] = buf[k >> 3] >> (k & 7) & 1 ? Q - 1 : 1; k++; i++; }
      if (i === N) return out;
    }
  }
  /** SimpleBitUnpack's order: little-endian, BITS a coefficient, from AT. */
  function unpack(buf, at, bits) {
    const out = new Int32Array(N); let have = 0, held = 0;
    for (let i = 0; i < N; i++) { while (have < bits) { held += buf[at++] * 2 ** have; have += 8; } const top = 2 ** bits; out[i] = held % top; held = Math.floor(held / top); have -= bits; }
    return out;
  }
  /** Algorithm 21: the hint as K rows of N marks, or null. One hint has one spelling: positions strictly rise within a row, the row counters never fall
   *  and never pass OMEGA, and unused places are zero. */
  function readHint(y) {
    const rows = []; let at = 0;
    for (let i = 0; i < K; i++) {
      const end = y[OMEGA + i], row = new Uint8Array(N); if (end < at || end > OMEGA) return null;
      for (let n = at; n < end; n++) { if (n > at && y[n] <= y[n - 1]) return null; row[y[n]] = 1; }
      rows.push(row); at = end;
    }
    for (; at < OMEGA; at++) if (y[at] !== 0) return null;
    return rows;
  }
  /** Algorithm 40: the high part of r, moved one step (mod 16) toward the side the hint names. */
  function useHint(hinted, r) {
    let r0 = r % (2 * GAMMA2), r1; if (r0 > GAMMA2) r0 -= 2 * GAMMA2;
    if (r - r0 === Q - 1) { r1 = 0; r0 -= 1; } else r1 = (r - r0) / (2 * GAMMA2);
    return hinted ? (r0 > 0 ? r1 + 1 : r1 + 15) % 16 : r1;
  }
  /** Every byte of the commitment hash. */
  const same = (x, y) => { let off = 0; for (let i = 0; i < CTILDE; i++) off |= x[i] ^ y[i]; return off === 0; };
  /** What a key costs once: the matrix in NTT form, t1 * 2^D in NTT form, and tr. The last few are kept. */
  const kept = new Map();
  function expand(key) {
    const name = String.fromCharCode.apply(null, key); let e = kept.get(name); if (e) return e;
    const rho = key.subarray(0, 32), a = [], t1 = [];
    for (let r = 0; r < K; r++) {
      const row = []; for (let s = 0; s < L; s++) { const seed = new Uint8Array(34); seed.set(rho); seed[32] = s; seed[33] = r; row.push(rejNttPoly(seed)); } a.push(row);
      const t = unpack(key, 32 + 320 * r, 10); for (let n = 0; n < N; n++) t[n] <<= D; t1.push(ntt(t));
    }
    e = { a, t1, tr: shake256([key], 64) }; if (kept.size >= 16) kept.delete(kept.keys().next().value); kept.set(name, e); return e;
  }

  /** The bytes of a Uint8Array, copied by the engine itself and not by any method the caller could have put on it; null for anything else. */
  const bytesOf = (x) => { try { return Object.prototype.toString.call(x) === '[object Uint8Array]' ? Uint8Array.prototype.slice.call(new Uint8Array(x.buffer, x.byteOffset, x.byteLength)) : null; } catch (e) { return null; } };

  function verify(publicKey, message, signature, ctx = new Uint8Array(0)) {
    const key = bytesOf(publicKey), msg = bytesOf(message), sig = bytesOf(signature), context = bytesOf(ctx);
    if (!key || !msg || !sig || !context || key.length !== LEN.key || sig.length !== LEN.sig || context.length > 255) return false;
    const ctilde = sig.subarray(0, CTILDE), hint = readHint(sig.subarray(CTILDE + L * 640)); if (!hint) return false;
    const z = [];
    for (let s = 0; s < L; s++) {
      const p = unpack(sig, CTILDE + 640 * s, 20);
      for (let n = 0; n < N; n++) { const v = GAMMA1 - p[n]; if (v >= GAMMA1 - BETA || v <= BETA - GAMMA1) return false; p[n] = v < 0 ? v + Q : v; }
      z.push(ntt(p));
    }
    const { a, t1, tr } = expand(key), mu = shake256([tr, [0, context.length], context, msg], 64), ch = ntt(sampleInBall(ctilde)), w1 = new Uint8Array(K * N / 2);
    for (let r = 0; r < K; r++) {
      const w = new Int32Array(N), row = a[r], t = t1[r];
      for (let n = 0; n < N; n++) { let v = (Q - ch[n]) * t[n]; for (let s = 0; s < L; s++) v += row[s][n] * z[s][n]; w[n] = v % Q; }
      invNtt(w);
      for (let n = 0; n < N; n += 2) w1[(r * N + n) / 2] = useHint(hint[r][n], w[n]) | useHint(hint[r][n + 1], w[n + 1]) << 4;
    }
    return same(shake256([mu, w1], CTILDE), ctilde);
  }
  return Object.freeze({ LEN, verify, _internals: { Q, N, K, L, GAMMA1, GAMMA2, BETA, OMEGA, CTILDE, shake128, shake256, ntt, invNtt, rejNttPoly, sampleInBall, unpack, readHint, useHint, same } });
})();
/* <<< gift-block mldsa65-verify <<< */

/* >>> gift-block full-write · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* full-write: write a whole answer to stdout, all of it or none of it. Node reports a write to a regular file that
   only partly fit (a full disk, a file-size limit, a quota) as a success and drops the count, so into a regular file
   the bytes are counted here, and an answer that did not all fit is taken back out, but only when the file grew by
   exactly what this run wrote: then nothing that was there before and nothing another writer added is removed.
   Into a pipe or a terminal the answer is one write. A reader that has gone away (EPIPE) is not an error. Any other
   failure to write sets process.exitCode to failCode and says so in one line on stderr, prefixed with name.
   Never throws. The shape is cosine-fold's emit() (the cosine-fold Gift, Plumb v2).
   Joins: cosine-fold's emit() (the same logic, left in place: its bytes are the blessed ones). */
function fullWrite(text, failCode, name) {
  var fs = require("fs"), st = null, said = false;
  function failed(e, kept) {
    if (said || (e && e.code === "EPIPE")) return;
    said = true;
    var what = kept === 0 ? ": nothing was kept" : (kept > 0 ? ": a partial file may remain" : "");
    try { process.stderr.write(name + ": cannot write the whole output (" + ((e && e.code) || "error") + ")" + what + "\n"); } catch (x) {}
    process.exitCode = failCode;
  }
  try { st = fs.fstatSync(1); } catch (x) {}
  if (st && st.isFile()) {
    var buf = Buffer.from(String(text), "utf8"), off = 0;
    try {
      while (off < buf.length) {
        var n = fs.writeSync(1, buf, off, buf.length - off);
        if (!(n > 0)) { var short = new Error("short write"); short.code = "EIO"; throw short; }
        off += n;
      }
    } catch (e) {
      var kept = off;
      try { if (off > 0 && fs.fstatSync(1).size === st.size + off) { fs.ftruncateSync(1, st.size); kept = 0; } } catch (x) {}
      failed(e, kept);
    }
    return;
  }
  process.stdout.on("error", function (e) { failed(e); });
  process.stdout.write(String(text), function (e) { if (e) failed(e); });
}
/* <<< gift-block full-write <<< */

const VERSION = '1.0.0';
const EDGE = "mldsa65-verify says whether one ML-DSA-65 signature is one key's over one file's bytes and one context; it does NOT say whose key that is, make a key or a signature, or read ML-DSA-44, ML-DSA-87 or HashML-DSA, and it reads the whole file into memory.";
const SPKI = Uint8Array.of(0x30, 0x82, 0x07, 0xb2, 0x30, 0x0b, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x03, 0x12, 0x03, 0x82, 0x07, 0xa1, 0x00);
const WHY = Object.freeze({
  shape: 'the key, the message and the signature are bytes (a Uint8Array), and so is a context',
  key: 'that is not an ML-DSA-65 public key: 1,952 bytes, or 1,974 in their SPKI wrapper, as they are or in base64 or PEM',
  signature: 'that is not an ML-DSA-65 signature: 3,309 bytes, as they are or in base64',
  context: 'a context is at most 255 bytes',
  match: 'this key did not sign these bytes for this context',
});

const isBytes = (x) => Object.prototype.toString.call(x) === '[object Uint8Array]';
/** Bytes that are base64 text -> the bytes they spell, or null. White space is let by, since OpenSSL breaks its lines; any other second spelling isn't. */
function fromBase64(bytes) {
  if (bytes.length > 8192) return null;                        // no key or signature here is a third of that
  const text = String.fromCharCode.apply(null, bytes).replace(/[ \t\r\n]+/g, '');
  try { const raw = atob(text); return raw.length && btoa(raw) === text ? Uint8Array.from(raw, (c) => c.charCodeAt(0)) : null; } catch (_notBase64) { return null; }
}
/** A public key in any spelling -> its 1,952 bytes, or null. The length says which spelling it is, and no two share one. */
function readKey(bytes) {
  const unwrap = (b) => (b === null ? null : b.length === mldsa65.LEN.key ? b : b.length === mldsa65.LEN.key + SPKI.length && SPKI.every((v, i) => b[i] === v) ? b.subarray(SPKI.length) : null);
  if (bytes.length === mldsa65.LEN.key || bytes.length === mldsa65.LEN.key + SPKI.length) return unwrap(bytes);
  if (bytes.length > 8192) return null;
  const pem = String.fromCharCode.apply(null, bytes).match(/^\s*-----BEGIN PUBLIC KEY-----([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----\s*$/);
  return unwrap(fromBase64(pem ? Uint8Array.from(pem[1], (c) => c.charCodeAt(0)) : bytes));
}
const readSignature = (bytes) => { const b = bytes.length === mldsa65.LEN.sig ? bytes : fromBase64(bytes); return b && b.length === mldsa65.LEN.sig ? b : null; };

const no = (law) => ({ ok: false, law, why: WHY[law] });
function check(asked) {
  const { key, message, signature, context = new Uint8Array(0) } = Object(asked);
  if (![key, message, signature, context].every(isBytes)) return no('shape');
  const k = readKey(key), s = readSignature(signature);
  return k === null ? no('key') : s === null ? no('signature') : context.length > 255 ? no('context') : mldsa65.verify(k, message, s, context) ? { ok: true } : no('match');
}
/** The answer as one line, its names in order, so two machines print the same bytes. */
const line = (a) => JSON.stringify(a.ok ? { ok: true } : { law: a.law, ok: false, why: a.why }) + '\n';

const HELP = `mldsa65-verify ${VERSION} — was this file signed by the holder of this key? (ML-DSA-65, FIPS 204)

  node mldsa65-verify.js check KEY FILE SIGNATURE [--context TEXT]

  KEY         the public key: 1,952 bytes, or their SPKI wrapper (OpenSSL's DER), or either in base64 or PEM
  FILE        what was signed, exactly as it was signed
  SIGNATURE   3,309 bytes, or those in base64
  --context   the context it was signed for, if there was one: at most 255 bytes of UTF-8

exit 0 it holds · 3 it doesn't, or something handed in isn't what it should be (the line says which) · 2 usage

${EDGE}
`;
function main(argv) {
  const fs = require('node:fs'), usage = (s) => { process.exitCode = 2; process.stderr.write(s + '\n'); };
  if (argv[0] === '--help' || argv[0] === '-h') return fullWrite(HELP, 1, 'mldsa65-verify');
  const at = argv.indexOf('--context'), said = at < 0 ? '' : argv[at + 1], rest = at < 0 ? argv : argv.slice(0, at).concat(argv.slice(at + 2));
  if (rest[0] !== 'check' || rest.length !== 4 || said === undefined) return usage('usage: node mldsa65-verify.js check KEY FILE SIGNATURE [--context TEXT]');
  let key, message, signature;
  try { [key, message, signature] = rest.slice(1).map((f) => fs.readFileSync(f)); } catch (e) { return usage('mldsa65-verify: ' + e.message); }
  const answer = check({ key, message, signature, context: new TextEncoder().encode(said) });
  process.exitCode = answer.ok ? 0 : 3;
  fullWrite(line(answer), 1, 'mldsa65-verify');
}

const API = Object.freeze({ verify: mldsa65.verify, check, line, LEN: mldsa65.LEN, VERSION, EDGE, _internals: mldsa65._internals });
if (typeof module === 'object' && module.exports) {
  module.exports = API;
  if (require.main === module) main(process.argv.slice(2));
} else globalThis.mldsa65Verify = API;
