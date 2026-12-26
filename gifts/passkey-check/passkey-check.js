#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// passkey-check — did this person just say yes to this? Your page asks a fingerprint, a face or a security key to sign something. What comes back is
// four pieces of base64url, and passkey-check says whether they are that key's yes to exactly what you asked, or which one thing is wrong.
//
//   node passkey-check.js check CASE.json
//   const { check } = require('./passkey-check.js');  check({ asked, key, answer })
//
//   asked   what YOU wrote down before you asked: { challenge, origin, site } and, if a touch alone will do, proof: "touch"
//             challenge  the bytes you sent, base64url · origin  "https://shop.example" · site  "shop.example" (the rpId)
//   key     what you kept when the key was made: { id, spki, count } and, if you kept it, copied
//             spki  the browser's own getPublicKey(), base64url: no CBOR to read, here or anywhere · count  the number this returned last time, 0 at first
//   answer  what came back: { id, client, auth, sig } = rawId, clientDataJSON, authenticatorData, signature
//
//   -> { ok: true, count, copied }     write count down before you act on the yes, so the same yes can't be used twice
//   -> { ok: false, why }              one word from WHY, the first thing that was wrong
//
// The checks are W3C Web Authentication's own (Level 2, section 7.2), with the choices it leaves open closed: never inside another page, no extra data, and a
// person who proved who they are unless you say a touch will do. Keys: P-256, Ed25519 and RSA of 2048 bits or more, which is what phones, laptops and
// security keys make. The arithmetic is Node's own crypto.
// passkey-check says whether a signature is that key's yes to exactly the challenge, page and site you asked with; it does NOT know who the person is, what the
// challenge stood for, whether you asked too long ago, or whether you took this same answer before.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';

const VERSION = 'v1';
const EDGE = "passkey-check says whether a signature is that key's yes to exactly the challenge, page and site you asked with; it does NOT know who the person is, what the challenge stood for, whether you asked too long ago, or whether you took this same answer before.";
const WHY = Object.freeze({
  'not-a-case': 'asked, key or answer is missing a part, or a part is not what it should be',
  'another-key': 'the answer names another key than the one you kept',
  'unknown-kind': 'the kept key is not P-256, Ed25519 or RSA of 2048 bits or more',
  'not-a-yes': 'it was made for something else, such as making a new key',
  'another-challenge': 'it says yes to something else',
  'another-page': 'it was signed on another page',
  'inside-a-page': 'it was signed inside somebody else\'s page',
  'another-site': 'the key was asked by another site',
  'nobody-there': 'nobody touched the key',
  'nobody-proved': 'somebody touched it, and the key did not check who',
  'extra-data': 'the key sent more than was asked for',
  'kind-changed': 'it says it is copied between devices and was not before, or the other way round, or it contradicts itself',
  'bad-signature': 'the signature is not that key\'s',
  'count-went-back': 'the key\'s own counter did not go up: there may be two of it, or you have had this answer before',
});
const TOUCHED = 0x01, PROVED = 0x04, MAY_COPY = 0x08, IS_COPIED = 0x10, NEW_KEY = 0x40, MORE = 0x80;
const MOST = 65536;                                    // letters in any one part: far more than a browser sends

const no = (why) => ({ ok: false, why });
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
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (x) => typeof x === 'string' && x !== '' && x.length <= MOST;
/* base64url in its one spelling. The same bytes written another way are refused, so two spellings can't pass for two answers. */
function bytes(x) {
  if (!text(x) || !/^[A-Za-z0-9_-]+$/.test(x)) return null;
  const b = Buffer.from(x, 'base64url'); return b.toString('base64url') === x ? b : null;
}

/* The kept key, and how its kind signs. null when it isn't one of the three. */
function readKey(crypto, spki) {
  let k; try { k = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' }); } catch (e) { return null; }
  if (!k.export({ format: 'der', type: 'spki' }).equals(spki)) return null;                                      // one spelling again, and nothing after it
  const d = k.asymmetricKeyDetails || {};
  if (k.asymmetricKeyType === 'ec' && d.namedCurve === 'prime256v1') return { hash: 'sha256', key: k };
  if (k.asymmetricKeyType === 'ed25519') return { hash: null, key: k };
  if (k.asymmetricKeyType === 'rsa' && d.modulusLength >= 2048) return { hash: 'sha256', key: k };
  return null;
}

function check(input) {
  const crypto = require('crypto');
  const { asked, key, answer } = plain(input) ? input : {};
  if (!plain(asked) || !plain(key) || !plain(answer)) return no('not-a-case');
  const [challenge, id, spki] = [bytes(asked.challenge), bytes(key.id), bytes(key.spki)];
  const [client, auth, sig] = [bytes(answer.client), bytes(answer.auth), bytes(answer.sig)];
  if (!challenge || challenge.length < 16 || !text(asked.origin) || !text(asked.site) || ![undefined, 'person', 'touch'].includes(asked.proof)) return no('not-a-case');
  if (!id || !spki || !Number.isSafeInteger(key.count) || key.count < 0 || ![undefined, true, false].includes(key.copied)) return no('not-a-case');
  if (!bytes(answer.id) || !client || !auth || !sig || auth.length < 37) return no('not-a-case');

  if (answer.id !== key.id) return no('another-key');
  const how = readKey(crypto, spki); if (!how) return no('unknown-kind');

  /* What the browser says: for what, to which challenge, on which page. */
  let c; try { c = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(client)); } catch (e) { return no('not-a-case'); }
  if (!plain(c)) return no('not-a-case');
  if (c.type !== 'webauthn.get') return no('not-a-yes');
  if (c.challenge !== asked.challenge) return no('another-challenge');
  if (c.origin !== asked.origin) return no('another-page');
  if ((c.crossOrigin !== undefined && c.crossOrigin !== false) || c.topOrigin !== undefined) return no('inside-a-page');

  /* What the key says: which site, who was there, what kind of key it is. */
  const flags = auth[32];
  if (!auth.subarray(0, 32).equals(crypto.createHash('sha256').update(asked.site, 'utf8').digest())) return no('another-site');
  if (!(flags & TOUCHED)) return no('nobody-there');
  if (asked.proof !== 'touch' && !(flags & PROVED)) return no('nobody-proved');
  if (auth.length !== 37 || (flags & (NEW_KEY | MORE))) return no('extra-data');
  const copied = !!(flags & MAY_COPY);
  if (((flags & IS_COPIED) && !copied) || (key.copied !== undefined && key.copied !== copied)) return no('kind-changed');

  /* And whether that key really said it. The counter is read only after this: before it, it's anybody's number. */
  const said = Buffer.concat([auth, crypto.createHash('sha256').update(client).digest()]);
  let good = false; try { good = crypto.verify(how.hash, said, how.key, sig); } catch (e) { good = false; }
  if (!good) return no('bad-signature');
  const count = auth.readUInt32BE(33);                 // most passkeys always say 0, the standard's way of saying they don't count
  if ((count || key.count) && count <= key.count) return no('count-went-back');
  return { ok: true, count, copied };
}

const api = { check, WHY, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;

function cli() {
  const HELP = [
    'passkey-check ' + VERSION + ' — did this person just say yes to this? (MIT, zero dependencies)',
    '  node passkey-check.js check CASE.json   {"asked": {challenge, origin, site}, "key": {id, spki, count}, "answer": {id, client, auth, sig}}',
    '  answers {"ok":true,"count":N,"copied":false} or {"ok":false,"why":"..."}',
    '  exit 0 yes · 1 no, and why · 2 usage, or a file that can\'t be read',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (argv[0] === '--help' || argv[0] === '-h') { fullWrite(HELP + '\n', 1, 'passkey-check'); return; }
  if (argv[0] !== 'check' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let input; try { input = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { process.stderr.write('passkey-check: that file can\'t be read as JSON\n'); process.exitCode = 2; return; }
  const r = check(input); process.exitCode = r.ok ? 0 : 1;
  fullWrite(JSON.stringify(r) + '\n', 1, 'passkey-check');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
