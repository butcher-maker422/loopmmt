# public-address — on the street, or in the house?

Your program fetches a web address somebody else typed: a link preview, a webhook, a picture in a letter. Type the right one and it looks inside your own network for them. The usual check is three private ranges. It misses these:

```js
const { isPublic, judge } = require('./public-address.js');
isPublic('169.254.169.254');           // false  the cloud's page of secrets
isPublic('::ffff:127.0.0.1');          // false  this machine, in an IPv6 coat
isPublic('64:ff9b::10.0.0.1');         // false  a private address, by way of a translator
isPublic('100.64.0.1');                // false  a phone company's inside
isPublic('012.0.0.1');                 // false  twelve to one program, ten to the next
isPublic('8.8.8.8');                   // true
```

`judge` says why:

```js
judge('::ffff:127.0.0.1')
// { ok: true, address: '0000:0000:0000:0000:0000:ffff:7f00:0001', family: 6, public: false, kind: 'loopback', carries: '127.0.0.1' }
```

What it can't read isn't public. In doubt, no.

It judges an address, not a name, so use it like this. Look the name up, judge **every** answer, and connect to the one you judged. Ask for the name again and it may answer differently:

```js
const answers = await require('dns').promises.lookup(host, { all: true });
if (!answers.length || !answers.every((a) => isPublic(a.address))) throw new Error('not out there');
const { address, family } = answers[0];
https.get({ host, servername: host, path, lookup: (h, o, cb) => (o.all ? cb(null, [{ address, family }]) : cb(null, address, family)) });
```

And do it again for each redirect.

```
node public-address.js 169.254.169.254 8.8.8.8
```

public-address says whether an IP address is out on the public internet; it does NOT look up a name, open a connection, or know what your own network calls private.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_public-address.js`.
