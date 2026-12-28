#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// saves-in-a-box — somewhere for a game in a sealed frame to save, without letting it out of the frame.
//
//   node saves-in-a-box.js at CASE.json   CASE {"most": letters, "kept": {name: words}, "heard": [message, ...]}: what came out of the frame, in order
//
// EDGE: saves-in-a-box carries what a sealed page wants kept, and no more; it does NOT seal the frame (your `sandbox` does that) or read what's in a save.
//
// MIT License. No dependencies. No network, no clock, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1', EDGE = 'saves-in-a-box carries what a sealed page wants kept, and no more; it does NOT seal the frame (your `sandbox` does that) or read what\'s in a save.';
const HELP = 'saves-in-a-box' + ' ' + VERSION + ' — somewhere for a game in a sealed frame to save, without letting it out of the frame.' + '\n\n  node saves-in-a-box.js at CASE.json\n\nCASE   ' + '{"most": letters, "kept": {name: words}, "heard": [message, ...]}: what came out of the frame, in order' + '\nEXIT   0 answered as JSON on stdout · 1 refused, {"law": ...} on stderr · 2 bad usage\nEDGE   ' + EDGE + '\n';
const no = (law) => ({ ok: false, law });

const MARK = 'saves-in-a-box:1:', NAME = 400, ROOM = '\u0000room';
// INSIDE the frame, as the first script on the page: inside(window) -> true if it put a localStorage there, false if the page has one that works, or isn't in one of these frames
//   The words are the browser's own (getItem, setItem, removeItem, key, length, clear, and plain names) and they answer at once, because what was kept came in with the frame. Every change is told to the page outside
function inside(w) {
  let own = false; try { w.localStorage.getItem('x'); own = true; } catch (e) { own = false; } if (own || typeof w.name !== 'string' || !w.name.startsWith(MARK)) return false;
  let kept = {}; try { kept = JSON.parse(w.name.slice(MARK.length)); } catch (e) { kept = {}; } w.name = ''; const has = new Map(Object.entries(kept)), room = Number(has.get(ROOM)) || 5000000, tell = (m) => w.parent.postMessage(Object.assign({ box: 1 }, m), '*'); has.delete(ROOM); let used = 0; for (const [k, v] of has) used += k.length + v.length;
  const base = {
    getItem: (k) => (has.has(String(k)) ? has.get(String(k)) : null), key: (i) => { const k = [...has.keys()][i]; return k === undefined ? null : k; },
    setItem(k, v) { k = String(k); v = String(v); const more = used - (has.has(k) ? k.length + has.get(k).length : 0) + k.length + v.length; if (more > room) { const e = new Error('no room'); e.name = 'QuotaExceededError'; throw e; } if (has.get(k) === v) return; used = more; has.set(k, v); tell({ set: k, to: v }); },
    removeItem(k) { k = String(k); if (!has.has(k)) return; used -= k.length + has.get(k).length; has.delete(k); tell({ drop: k }); }, clear() { for (const k of [...has.keys()]) base.removeItem(k); },
  };
  const store = new Proxy(base, { get: (t, k) => (k === 'length' ? has.size : k in t ? t[k] : has.has(k) ? has.get(k) : undefined), set: (t, k, v) => { t.setItem(k, v); return true; }, deleteProperty: (t, k) => { t.removeItem(k); return true; }, ownKeys: () => [...has.keys()], has: (t, k) => k in t || has.has(k), getOwnPropertyDescriptor: (t, k) => (has.has(k) ? { value: has.get(k), writable: true, enumerable: true, configurable: true } : undefined) });
  Object.defineProperty(w, 'localStorage', { value: store, configurable: true }); tell({ ready: 1 }); return true;
}
// heard(message, most, held) -> what a message from the frame comes to: {set, to} | {drop} | {ready} | {full} | null for anything else at all. held: Map of name -> how many letters it takes up now
function heard(m, most, held) {
  if (!m || typeof m !== 'object' || m.box !== 1) return null; if (m.ready === 1) return { ready: true }; if (typeof m.drop === 'string') return m.drop.length < NAME ? { drop: m.drop } : null;
  if (typeof m.set !== 'string' || typeof m.to !== 'string' || !m.set || m.set.length >= NAME || m.set === ROOM) return null; let used = m.set.length + m.to.length; for (const [k, n] of held) if (k !== m.set) used += n; if (used > most) return { full: true }; return { set: m.set, to: m.to };
}
// OUTSIDE: outside({frame, src, store, most: 5000000, said, window}) -> {open(), shut(), used()}
//   frame: the iframe, in its place, with a `sandbox` that does NOT say allow-same-origin, and pointed nowhere yet. src: the page to put in it
//   store: {all() -> {name: words} or a promise of it, set(name, words), drop(name)}, wherever you keep things for this one page. said('ready' | 'full')
function outside(o) {
  const w = o.window || globalThis, most = o.most || 5000000, held = new Map(), said = o.said || (() => {}); let on = false;
  const hear = (e) => { if (!on || e.source !== o.frame.contentWindow) return; const x = heard(e.data, most, held); if (!x) return; if (x.set !== undefined) { held.set(x.set, x.set.length + x.to.length); o.store.set(x.set, x.to); } else if (x.drop !== undefined) { held.delete(x.drop); o.store.drop(x.drop); } else said(x.ready ? 'ready' : 'full'); };
  return {
    // a browser reads a frame's name once, as it goes into the page: so it's taken out, named, and put back where it was
    open() { const go = (kept) => { const all = Object.assign({}, kept); held.clear(); for (const k of Object.keys(all)) if (typeof all[k] === 'string') held.set(k, k.length + all[k].length); else delete all[k]; if (!on) w.addEventListener('message', hear); on = true; const f = o.frame, up = f.parentNode, next = f.nextSibling; f.remove(); f.name = MARK + JSON.stringify(Object.assign(all, { [ROOM]: String(most) })); f.src = o.src; up.insertBefore(f, next); }, got = o.store.all(); return got && typeof got.then === 'function' ? got.then(go) : go(got); },
    shut() { on = false; w.removeEventListener('message', hear); o.frame.removeAttribute('src'); o.frame.name = ''; }, used: () => [...held.values()].reduce((a, b) => a + b, 0),
  };
}
// at(case) -> {ok, says: ['kept' | 'dropped' | 'ready' | 'full' | 'nothing', ...], kept, used}
function at(c) {
  const words = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.values(o).every((v) => typeof v === 'string'); if (!c || typeof c !== 'object' || !Array.isArray(c.heard) || !words(c.kept)) return no('case'); if (!Number.isInteger(c.most) || c.most < 0) return no('most');
  const kept = new Map(Object.entries(c.kept)), held = new Map([...kept].map(([k, v]) => [k, k.length + v.length])), says = c.heard.map((m) => { const x = heard(m, c.most, held); if (!x) return 'nothing'; if (x.set !== undefined) { kept.set(x.set, x.to); held.set(x.set, x.set.length + x.to.length); return 'kept'; } if (x.drop !== undefined) { kept.delete(x.drop); held.delete(x.drop); return 'dropped'; } return x.ready ? 'ready' : 'full'; });
  return { ok: true, says, kept: [...kept].sort((a, b) => (a[0] < b[0] ? -1 : 1)), used: [...held.values()].reduce((a, b) => a + b, 0) };
}

function cli(argv, out, err) {
  if (argv.length === 1 && argv[0] === '--help') { out(HELP); return 0; }
  if (argv.length !== 2 || argv[0] !== 'at') { err(HELP); return 2; }
  let c; try { c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { err('{"law":"unreadable"}\n'); return 1; }
  const got = at(c); if (!got.ok) { err(JSON.stringify({ law: got.law }) + '\n'); return 1; } delete got.ok; out(JSON.stringify(got) + '\n'); return 0;
}

const api = { VERSION, EDGE, inside, outside, heard, at };
if (typeof module === 'object' && module.exports) module.exports = api; else if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['saves-in-a-box'] = api; }
if (typeof require === 'function' && typeof module === 'object' && require.main === module) process.exitCode = cli(process.argv.slice(2), (s) => process.stdout.write(s), (s) => process.stderr.write(s));
})();
