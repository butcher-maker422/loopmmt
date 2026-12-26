# passkey-check — did this person just say yes to this?

Your page can ask for a fingerprint, a face or a security key, and most phones and laptops can answer. What comes back is four pieces of base64url. This says whether they are that key's yes to exactly what you asked, and if they aren't, which one thing is wrong.

One file, no dependencies, no framework, and no CBOR anywhere: the browser hands over the public key already unpacked, and that's the one you keep.

```
node passkey-check.js check case.json
{"ok":true,"count":9,"copied":false}
{"ok":false,"why":"another-challenge"}
```

## In your page

```js
// once, to make the key. Keep id, spki, copied, and a count of 0.
const made = await navigator.credentials.create({ publicKey: {
  challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { id: 'shop.example', name: 'The shop' },
  user: { id: new TextEncoder().encode('1001'), name: 'ana', displayName: 'Ana' },
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -8 }, { type: 'public-key', alg: -257 }],
  authenticatorSelection: { userVerification: 'required' } } });
const u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const key = { id: u(made.rawId), spki: u(made.response.getPublicKey()), count: 0, copied: !!(new Uint8Array(made.response.getAuthenticatorData())[32] & 8) };

// each time, to ask. The challenge comes from your server.
const a = await navigator.credentials.get({ publicKey: { challenge, rpId: 'shop.example', userVerification: 'required',
  allowCredentials: [{ type: 'public-key', id: rawId }] } });
const answer = { id: u(a.rawId), client: u(a.response.clientDataJSON), auth: u(a.response.authenticatorData), sig: u(a.response.signature) };
```

A key you've only just made has proved nothing. Ask it for one yes, and check that, before you keep it.

## On your server

```js
const { check } = require('./passkey-check.js');
const r = check({ asked: { challenge, origin: 'https://shop.example', site: 'shop.example' }, key, answer });
if (!r.ok) return refuse(r.why);
key.count = r.count;      // write this down first, then do what they said yes to
```

`asked` is what **you** wrote down before you asked, never what came back.

- **Ask about one thing.** Make the challenge the SHA-256 of a sentence that says the whole act and holds a number you use once ("order 4471, 38.50, to the blue house, 9f3c..."). Then a yes to one order can't be spent on another. A plain random number says only that somebody is there.
- **`copied`** tells you whether the key lives in one device or is copied to others by Apple, Google or a password manager. Keep it, and the check refuses a key that changes its story.
- **A touch without proof of who** is refused, unless you pass `proof: 'touch'`.

| why | |
|---|---|
| `another-challenge` | it says yes to something else |
| `another-page` · `another-site` · `inside-a-page` | it was signed on another page, for another site, or inside somebody else's page |
| `nobody-there` · `nobody-proved` | no touch, or a touch and no proof of who |
| `bad-signature` · `another-key` | that key didn't sign it, or it names another |
| `count-went-back` | the key's own counter didn't go up: there may be two of it, or you've had this answer before |
| `kind-changed` · `extra-data` · `not-a-yes` | it changed its story, sent more than was asked for, or was made for something else |
| `unknown-kind` · `not-a-case` | not P-256, Ed25519 or RSA of 2048 bits or more, or a part is missing |

## The edge

passkey-check says whether a signature is that key's yes to exactly the challenge, page and site you asked with; it does NOT know who the person is, what the challenge stood for, whether you asked too long ago, or whether you took this same answer before.

Most passkeys never count, so the counter can't be what stops a second use. Your number used once does that: cross it off before you act.

It runs on the server, in Node 16 or later (tested on 22). The checks are [W3C Web Authentication](https://www.w3.org/TR/webauthn-2/#sctn-verifying-assertion), section 7.2.

```
node test_passkey-check.js
```

MIT License. No dependencies.
