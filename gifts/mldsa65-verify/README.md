# mldsa65-verify — was this signed by that key?

Somebody hands you a file, a public key, and a signature made with ML-DSA-65, the kind that is meant to hold up when quantum computers can forge the ones
we use now. This tells you whether the three belong together. One file, nothing to install, small enough to read before you trust it.

```
node mldsa65-verify.js check key.pem letter.txt letter.sig
{"ok":true}
```

And when they don't:

```
{"law":"match","ok":false,"why":"this key did not sign these bytes for this context"}
```

It exits 0 for yes and 3 for no, so a script can ask. A key that isn't a key, or a signature of the wrong length, is said to be that and not called a forgery.

**In a page.** Chrome can check these by itself. Safari and Firefox couldn't when this was written (December 2026), and neither could Node 22. Load the file and
the answer is the same in all of them:

```js
mldsa65Verify.verify(keyBytes, messageBytes, signatureBytes)            // true or false, about a millisecond, never throws
mldsa65Verify.check({ key, message, signature, context })               // { ok: true }, or { ok: false, law, why }
```

**The key** may be its 1,952 raw bytes, the wrapped form OpenSSL writes (DER or PEM), or base64. **The signature** may be its 3,309 bytes or base64. If the signer
gave a **context**, say it with `--context`; without it the answer is no, and that is the point of a context.

To make a key and a signature to try it on, with Node 24 or later:

```
node -e '
const c = require("crypto"), fs = require("fs"), { publicKey, privateKey } = c.generateKeyPairSync("ml-dsa-65");
fs.writeFileSync("letter.txt", "Dear all, it was me.\n");
fs.writeFileSync("key.pem", publicKey.export({ type: "spki", format: "pem" }));
fs.writeFileSync("letter.sig", c.sign(null, fs.readFileSync("letter.txt"), privateKey));'
```

**What it is good for.** A download page that checks its own release. A record somebody has to be able to trust in thirty years. An app that has to work in
Safari.

**The edge.** mldsa65-verify says whether one ML-DSA-65 signature is one key's over one file's bytes and one context; it does NOT say whose key that is, make a key or a signature, or read ML-DSA-44, ML-DSA-87 or HashML-DSA, and it reads the whole file into memory.

```
node test_mldsa65-verify.js
```

The rules are FIPS 204's, Algorithms 3 and 8. The "Hello world" in the battery is from Project Wycheproof (C2SP, Apache-2.0).

MIT License. No dependencies.
