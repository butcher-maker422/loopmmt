#!/usr/bin/env node
// SPDX-License-Identifier: MIT
'use strict';
/*
 * changeover — change a file something live is reading, the way you frame a wall.
 *
 *   node changeover.js --reads CMD [--stands CMD] [--wait SECONDS] [--json] NEW PLACE
 *   node changeover.js --selftest | --help
 *   const { changeover, place } = require('./changeover.js')
 *
 * Built lying down (the new copy, out of the way). Checked for square (its reader reads it there). Braced (the older copy is
 * set beside the place). Stood up whole (one rename). Checked for plumb (its reader reads it where it stands). The brace
 * comes off after that and not before: on any no, the older copy goes back.
 *
 * Printed edge: changeover puts the older copy back, and can't take back what somebody read in between.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

/** A sentence out of anything. */
const words = (x, or) => { const s = String((x && x.message) || x || or).trim(); return s || or; };
/** A check says yes with `true` and with nothing else. -> null for a yes, or a sentence */
function check(fn, name) {
  let w; try { w = fn(); } catch (e) { return words(e, `the ${name} check threw`); }
  return w === true ? null : typeof w === 'string' && w.trim() ? w.trim() : `the ${name} check did not say yes`;
}
/** Do one act on a place. -> null when it's done, or a sentence */
function act(fn) {
  let w; try { w = fn(); } catch (e) { return words(e, 'it threw'); }
  return w === null ? null : words(w, 'it did not say it was done');
}
/** What's in a place. -> { bytes } | { none: true } | { why } */
function look(at) {
  let r; try { r = at.take(); } catch (e) { return { why: words(e, 'it threw') }; }
  if (r && r.none === true) return { none: true };
  if (r && !r.why && r.bytes instanceof Uint8Array) return { bytes: Buffer.from(r.bytes) };
  return { why: words(r && r.why, 'it could not be read') };
}
const same = (a, b) => (a.bytes && b.bytes ? a.bytes.equals(b.bytes) : a.none === true && b.none === true);

const CHANGED = 'somebody else changed it meanwhile';
/** -> { up, standing: new|old|none|other|unsure, at, why, mended }. Never throws. */
function changeover({ fresh, square, plumb, hold }) {
  const want = { bytes: Buffer.from(fresh) }, brace = hold.brace || null;
  let mended = null;
  const say = (standing, at, why) => ({ up: standing === 'new', standing, at, why, mended });
  const back = (older) => act(() => (older.bytes ? hold.put(older.bytes) : hold.clear()));
  const unbrace = () => (brace ? act(() => brace.clear()) : null);

  // A brace that's there already: the last run was cut short. The reader says which side of the check it died on.
  if (brace) {
    const left = look(brace);
    if (left.why) return say('unsure', 'brace', `an earlier run may have been cut short, and its brace can't be read: ${left.why}`);
    if (left.bytes) {
      const now = look(hold);
      if (now.why) return say('unsure', 'brace', `an earlier run was cut short, and what's in the place can't be read: ${now.why}`);
      if (now.bytes && check(plumb, 'plumb') === null) mended = 'kept';
      else {
        const w = back(left);
        if (!same(look(hold), left)) return say('unsure', 'brace', `an earlier run was cut short, and the older copy won't go back: ${w || 'it is not what was put there'}`);
        mended = 'put back';
      }
      unbrace();                                       // one that won't come off is written over below, or found again next time
    }
  }

  const older = look(hold);
  if (older.why) return say('unsure', 'look', `what's in the place can't be read: ${older.why}`);
  const before = older.none ? 'none' : 'old';
  const crooked = check(square, 'square');
  if (crooked) return say(before, 'square', crooked);
  if (same(older, want)) {                             // it's there already: write nothing, and say what its reader says
    const w = check(plumb, 'plumb'), now = look(hold);
    if (same(now, want)) return w ? say('old', 'plumb', w) : say('new', null, null);
    return say(now.why ? 'unsure' : 'other', 'plumb', now.why || CHANGED);
  }

  if (brace && older.bytes) {
    const w = act(() => brace.put(older.bytes));
    if (!same(look(brace), older)) { unbrace(); return say(before, 'brace', `the older copy could not be set beside it: ${w || 'it is not what was put there'}`); }
  }
  const again = look(hold);
  if (!same(again, older)) { unbrace(); return say(again.why ? 'unsure' : 'other', 'stand', again.why || CHANGED); }

  const stood = act(() => hold.put(want.bytes));
  const seen = look(hold), theirs = (x) => x.bytes && !same(x, want) && !same(x, older);
  let at = 'stand', why = stood || seen.why || 'it is not what was put there', now = seen;
  if (same(seen, want)) {
    const leans = check(plumb, 'plumb');
    now = look(hold);                                  // ours before the reading and ours after it, so ours is what was read
    if (!leans && same(now, want)) { const w = unbrace(); return say('new', null, stood || (w && `the older copy is still beside it: ${w}`)); }
    at = 'plumb'; why = leans || now.why || CHANGED;
  }
  if (same(now, older)) { unbrace(); return say(before, at, why); }
  if (theirs(now)) { unbrace(); return say('other', at, why === CHANGED ? why : `${why}; and ${CHANGED}`); }
  const w = back(older);
  const end = look(hold);
  if (same(end, older)) { unbrace(); return say(before, at, why); }
  if (theirs(end)) { unbrace(); return say('other', at, `${why}; and ${CHANGED}`); }
  return say('unsure', at, `${why}; and the older copy won't go back: ${w || end.why || 'it is not what was put there'}`);
}

/** A hold over a real file, with its brace beside it. Never through a link; never a folder or a pipe. */
function place(file, { mode = 0o600 } = {}) {
  const dir = path.dirname(file), C = fs.constants;
  const sync = () => { const d = fs.openSync(dir, 'r'); try { fs.fsyncSync(d); } finally { fs.closeSync(d); } };
  const spot = (to) => ({
    take() {
      let fd;
      try { fd = fs.openSync(to, C.O_RDONLY | C.O_NOFOLLOW | C.O_NONBLOCK); } catch (e) { return e.code === 'ENOENT' ? { none: true } : { why: e.message }; }
      try { return fs.fstatSync(fd).isFile() ? { bytes: fs.readFileSync(fd) } : { why: `${to} is not a file` }; } finally { fs.closeSync(fd); }
    },
    put(bytes) {
      const tmp = `${file}.fresh`;
      try {
        fs.rmSync(tmp, { force: true });
        const was = [file, `${file}.brace`].map((f) => fs.lstatSync(f, { throwIfNoEntry: false })).find(Boolean);
        const fd = fs.openSync(tmp, 'wx', 0o600);
        try {
          let n = 0; while (n < bytes.length) n += fs.writeSync(fd, bytes, n, bytes.length - n);
          const is = fs.fstatSync(fd);
          if (was && (was.uid !== is.uid || was.gid !== is.gid)) fs.fchownSync(fd, was.uid, was.gid);
          fs.fchmodSync(fd, was ? was.mode & 0o7777 : mode);
          fs.fsyncSync(fd);
        } finally { fs.closeSync(fd); }
        fs.renameSync(tmp, to); sync();
        return null;
      } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch (_) { /* its folder won't have it: nothing went in */ } return e.message; }
    },
    clear() { try { fs.rmSync(to, { force: true }); sync(); return null; } catch (e) { return e.message; } },
  });
  return Object.assign(spot(file), { brace: spot(`${file}.brace`) });
}

/** A check made of a shell command, run with a copy's path as its last argument. */
function command(cmd, file, seconds) {
  return () => {
    const r = spawnSync('/bin/sh', ['-c', `${cmd} "$1"`, 'sh', file], { encoding: 'utf8', timeout: seconds * 1000, killSignal: 'SIGKILL', maxBuffer: 1 << 26 });
    if (r.status === 0) return true;
    if (r.error && r.error.code === 'ETIMEDOUT') return `no answer in ${seconds} seconds`;
    const last = `${r.stdout || ''}\n${r.stderr || ''}`.trim().split('\n').pop().trim().slice(0, 300);
    return last || (r.error ? r.error.message : `it exited ${r.status === null ? r.signal : r.status}`);
  };
}

const SAYS = { new: 'the new one is up', old: 'the older one stands', none: "nothing is there, as before", other: "somebody else's copy is there, and it was left alone", unsure: 'somebody should look' };
const HELP = `changeover: change a file something live is reading, the way you frame a wall.

  node changeover.js --reads CMD [--stands CMD] [--wait SECONDS] [--json] NEW PLACE

  --reads CMD     the check. It's run with a copy's path as its last argument and says yes by exiting 0:
                  on NEW first (square), and on PLACE once the new copy is standing there (plumb)
  --stands CMD    another check for the second time, when you can ask whoever reads it in place
  --wait SECONDS  a check that hasn't answered by then said no (60)
  --json          the answer as one line: up, standing, at, why, mended

The older copy is kept at PLACE.brace until the new one is read in place, and goes back on any no. If a run is cut short,
run it again: it mends what was left first.

Exit: 0 the new one is up · 1 it isn't, and what was there before still is · 2 bad usage, nothing touched
      3 somebody should look
Edge: changeover puts the older copy back, and can't take back what somebody read in between.
`;

function main(argv, out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s)) {
  const o = { wait: 60 }, files = [];
  const bad = (w) => { err(`changeover: ${w}\n  node changeover.js --reads CMD [--stands CMD] [--wait SECONDS] [--json] NEW PLACE\n`); return 2; };
  if (argv.includes('--help')) { out(HELP); return 0; }
  if (argv.length === 1 && argv[0] === '--selftest') return selftest(out);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') o.json = true;
    else if (['--reads', '--stands', '--wait'].includes(a)) { if (argv[i + 1] === undefined) return bad(`${a} wants something after it`); o[a.slice(2)] = argv[++i]; }
    else if (a.startsWith('--')) return bad(`there's no ${a}`);
    else files.push(a);
  }
  const seconds = Number(o.wait);
  if (!o.reads || !o.reads.trim()) return bad('it needs --reads: who says whether a copy is good?');
  if (o.stands !== undefined && !o.stands.trim()) return bad('--stands is empty');
  if (files.length !== 2) return bad('it takes two files: the new copy, and the place');
  if (!(seconds > 0 && seconds <= 86400)) return bad('--wait is a number of seconds, up to a day');
  const [from, to] = files.map((f) => path.resolve(f));
  if ([to, `${to}.brace`, `${to}.fresh`].includes(from)) return bad('the new copy has to be somewhere else');
  let fresh; try { fresh = fs.readFileSync(from); } catch (e) { return bad(e.message); }
  const r = changeover({ fresh, square: command(o.reads, from, seconds), plumb: command(o.stands || o.reads, to, seconds), hold: place(to) });
  out(o.json ? `${JSON.stringify(r)}\n` : `${SAYS[r.standing]}${r.why ? `: ${r.at ? `${r.at}: ` : ''}${r.why}` : ''}${r.mended ? ` (an earlier run was cut short: ${r.mended === 'kept' ? 'what it left was good, and was kept' : 'the older copy was put back first'})` : ''}\n`);
  return r.up ? 0 : r.standing === 'old' || r.standing === 'none' ? 1 : 3;
}

function selftest(out) {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'changeover-')), at = path.join(dir, 'x');
  const go = (fresh, square, plumb) => changeover({ fresh: Buffer.from(fresh), square: () => square, plumb: () => plumb, hold: place(at) });
  const there = () => (fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : null), alone = () => fs.readdirSync(dir).length === (there() === null ? 0 : 1);
  const t = [];
  try {
    t.push(go('one', true, 'no').standing === 'none' && there() === null && alone());
    t.push(go('one', true, true).up && there() === 'one' && alone());
    t.push(go('two', 'no', true).at === 'square' && there() === 'one' && alone());
    t.push(go('two', true, 'no').at === 'plumb' && there() === 'one' && alone());
    t.push(go('two', true, undefined).standing === 'old' && there() === 'one');
    fs.writeFileSync(`${at}.brace`, 'one'); fs.writeFileSync(at, 'half');
    t.push(go('two', 'no', 'no').mended === 'put back' && there() === 'one' && alone());
    t.push(go('two', true, true).up && there() === 'two' && alone());
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const red = t.filter((x) => !x).length;
  out(`${red ? 'RED' : 'GREEN'}: ${t.length - red} of ${t.length}\n`);
  return red ? 1 : 0;
}

module.exports = { changeover, place, command, main };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
