// Trust & safety, round 2: private importance/dealbreakers, who can open a profile, report
// evidence, suspension, login/delete rate limits, photo link rotation, live unmatch events.
import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as ioClient } from 'socket.io-client';

const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roomie-safety2-'));
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = uploadDir;
// Lets each test pick its client IP with X-Forwarded-For (how a deployment behind one proxy works).
process.env.TRUST_PROXY = 'true';
const { createServer } = await import('../src/app.js');
const { db } = await import('../src/db.js');
const { QUESTIONS } = await import('../src/questions.js');
const { createLimiter, limits, resetRateLimits } = await import('../src/rateLimit.js');
const { parseTrustProxy } = await import('../src/config.js');
const { formatOpenReports, suspendUser, unsuspendUser, closeReport } = await import('../src/moderation.js');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const SUSPENDED = 'This account has been suspended. Contact the people running Roomie if you think this is a mistake.';

let server;
let origin;
before(async () => {
  ({ server } = createServer());
  await new Promise((r) => server.listen(0, r));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(uploadDir, { recursive: true, force: true });
});
beforeEach(() => resetRateLimits());

async function call(p, { method = 'GET', body, token, form, ip } = {}) {
  const res = await fetch(origin + p, {
    method,
    headers: {
      ...(form ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(ip ? { 'X-Forwarded-For': ip } : {}),
    },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, data, headers: res.headers, text };
}
const upload = (token) => {
  const form = new FormData();
  form.append('photo', new Blob([PNG], { type: 'image/png' }), 'x.png');
  return call('/api/me/photos', { method: 'POST', token, form });
};
const answers = (importance = 2) => Object.fromEntries(QUESTIONS.map((q) => [q.id, { value: 0, importance }]));
const profile = (extra = {}) => ({
  age: 22, gender: 'female', city: 'Dehradun', budgetMin: 5000, budgetMax: 9000, housing: 'either', genderPref: 'any',
  answers: answers(), ...extra,
});
let n = 0;
/** Registers (and by default onboards) a user; returns { id, token, email }. */
async function person(extra = {}, { onboard = true } = {}) {
  n += 1;
  const email = `p${n}@safety2.test`;
  const r = await call('/api/auth/register', { method: 'POST', ip: `10.0.${n % 250}.1`, body: { email, password: 'password1', name: `P${n} Person`, acceptTerms: true } });
  assert.equal(r.status, 201, `register ${email}`);
  if (onboard) {
    const u = await call('/api/me', { method: 'PUT', token: r.data.token, body: profile(extra) });
    assert.equal(u.data.user.onboarded, true);
  }
  return { id: r.data.user.id, token: r.data.token, email };
}
/** Connect x and y the way people do: x sends a request about y's listing, y accepts. */
async function matchUp(x, y) {
  const listing = (await call('/api/me/listing', { token: y.token })).data.listing;
  const r = await call('/api/requests', { method: 'POST', token: x.token, body: { listingId: listing.id } });
  assert.equal(r.status, 201, 'request sent');
  const a = await call(`/api/requests/${r.data.request.id}/accept`, { method: 'POST', token: y.token });
  assert.equal(a.status, 200, 'request accepted');
  return a.data.matchId;
}
const say = (token, matchId, body) => call(`/api/matches/${matchId}/messages`, { method: 'POST', token, body: { body } });

/* ------------------------- D1: private importance -------------------------- */

test('profile comparison: weights are the viewer\'s own, the other side\'s dealbreaker is not named', async () => {
  const viewer = await person({ answers: answers(1) });
  const other = await person({ answers: answers(3) });
  const comp = (await call(`/api/users/${other.id}`, { token: viewer.token })).data.compatibility;
  assert.ok(comp.breakdown.length > 0);
  for (const row of comp.breakdown) assert.equal(row.weight, 1, 'IMPORTANCE_WEIGHTS[1] from the viewer only');

  // After matching, the other person adds a dealbreaker the viewer doesn't meet.
  const matchId = await matchUp(viewer, other);
  const a = answers(3);
  a.smoking = { value: 3, importance: 3, dealbreaker: true };
  await call('/api/me', { method: 'PUT', token: other.token, body: { answers: a } });
  const seen = (await call(`/api/matches/${matchId}`, { token: viewer.token })).data.compatibility;
  assert.deepEqual(seen.blockers, ['Not a fit on one of their must-haves']);
  assert.equal(seen.breakdown.find((r) => r.questionId === 'smoking').weight, 1);
  const theirView = (await call(`/api/matches/${matchId}`, { token: other.token })).data.compatibility;
  assert.deepEqual(theirView.blockers, ['Your dealbreaker: Smoking'], 'you still see your own, by name');
});

/* ------------------------ D2: who can open a profile ----------------------- */

test('GET /users/:id: only for onboarded viewers who could see the person in Browse, or connections', async () => {
  const target = await person();
  const ok = await person();
  const setup = await person({}, { onboard: false });
  const elsewhere = await person({ city: 'Pune' });
  const pricey = await person({ budgetMin: 20000, budgetMax: 30000 });
  const sameOnly = await person({ gender: 'male', genderPref: 'same' });
  const dealbreak = answers();
  dealbreak.pets = { value: 2, importance: 3, dealbreaker: true }; // pets has 3 options (0..2)
  const picky = await person({ answers: dealbreak });

  assert.equal((await call(`/api/users/${target.id}`, { token: ok.token })).status, 200);
  for (const [who, label] of [[setup, 'not onboarded'], [elsewhere, 'other city'], [pricey, 'budgets apart'],
    [sameOnly, 'gender preference'], [picky, 'dealbreaker']]) {
    const r = await call(`/api/users/${target.id}`, { token: who.token });
    assert.equal(r.status, 404, label);
    assert.equal(r.data.error, 'Profile not found');
  }
  assert.equal((await call('/api/users/abc', { token: ok.token })).status, 404);

  // A match stays visible even after one side moves city.
  const matchId = await matchUp(target, ok);
  await call('/api/me', { method: 'PUT', token: ok.token, body: { city: 'Pune' } });
  const r = await call(`/api/users/${target.id}`, { token: ok.token });
  assert.deepEqual([r.status, r.data.relation], [200, { status: 'connected', matchId }]);
});

/* --------------------------- D4 + D11: evidence ---------------------------- */

test('report evidence: last 50 messages copied before the block, kept after block and deletion', async () => {
  const reporter = await person();
  const reported = await person();
  const matchId = await matchUp(reporter, reported);
  for (let i = 0; i < 30; i += 1) {
    await say(reporter.token, matchId, `r${i}`);
    await say(reported.token, matchId, `x${i}`);
  }
  await say(reported.token, matchId, 'pay now \u001b[2J please');
  resetRateLimits();

  const rep = await call('/api/reports', { method: 'POST', token: reporter.token, body: { userId: reported.id, reason: 'scam', matchId, block: true } });
  assert.deepEqual([rep.status, rep.data.blocked], [201, true]);
  const reportId = db.prepare('SELECT id FROM reports WHERE reporter_id = ?').get(reporter.id).id;
  const ev = db.prepare('SELECT * FROM report_evidence WHERE report_id = ? ORDER BY id').all(reportId);
  assert.equal(ev.length, 50);
  assert.equal(ev.at(-1).body, 'pay now \u001b[2J please', 'newest last');
  assert.equal(ev[0].body, 'x5', 'oldest of the last 50');
  assert.deepEqual(new Set(ev.map((e) => e.sender_id)), new Set([reporter.id, reported.id]), 'both sides');
  assert.ok(ev.every((e) => e.created_at));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM messages WHERE match_id = ?').get(matchId).n, 0, 'the chat itself is gone');

  // The CLI shows the copy, without the escape character.
  const out = formatOpenReports();
  assert.match(out, /last 50 messages \(copied when reported\)/);
  assert.match(out, /reported: pay now \[2J please/);
  // eslint-disable-next-line no-control-regex -- checks that no control characters reach the terminal
  assert.equal(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(out), false, 'no control characters printed');

  // The reported person deletes their account: the evidence stays with the report.
  assert.equal((await call('/api/me', { method: 'DELETE', token: reported.token, body: { password: 'password1', confirm: 'DELETE' } })).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM report_evidence WHERE report_id = ?').get(reportId).n, 50);
  assert.match(formatOpenReports(), /deleted account/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM report_evidence WHERE sender_id = ?').get(reported.id).n, 0,
    'the deleted account rows no longer point to it');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM report_evidence WHERE report_id = ? AND sender_id IS NULL').get(reportId).n, 26, 'x5..x29 plus the last message');
  assert.match(formatOpenReports(), /reported: pay now \[2J please/, 'still labelled as the reported person');

  // The reporter deletes theirs: the report and its evidence go with it.
  assert.equal((await call('/api/me', { method: 'DELETE', token: reporter.token, body: { password: 'password1', confirm: 'DELETE' } })).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM report_evidence WHERE report_id = ?').get(reportId).n, 0);
});

test('report without a matching match copies nothing; details reject control characters', async () => {
  const a = await person();
  const b = await person();
  const c = await person();
  const mAB = await matchUp(a, b);
  await say(a.token, mAB, 'hello');
  const report = (body) => call('/api/reports', { method: 'POST', token: c.token, body });

  // C is not part of A-B's match: nothing is copied and the match id is dropped.
  assert.equal((await report({ userId: a.id, reason: 'scam', matchId: mAB })).status, 201);
  const row = db.prepare('SELECT * FROM reports WHERE reporter_id = ?').get(c.id);
  assert.equal(row.match_id, null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM report_evidence WHERE report_id = ?').get(row.id).n, 0);

  for (const bad of ['a\u0000b', 'esc \u001b[31m', 'bell\u0007', 'c1\u0085', 'lone\rcr', 'del\u007f']) {
    const r = await call('/api/reports', { method: 'POST', token: c.token, body: { userId: b.id, reason: 'other', details: bad } });
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal(r.data.error, 'Details contain characters that are not allowed');
  }
  const good = await call('/api/reports', { method: 'POST', token: c.token, body: { userId: b.id, reason: 'other', details: 'line one\r\nline\ttwo' } });
  assert.equal(good.status, 201);
  assert.equal(db.prepare('SELECT details FROM reports WHERE reporter_id = ? AND reported_id = ?').get(c.id, b.id).details, 'line one\nline\ttwo');
  closeReport(row.id);
});

/* ----------------------------- D5: suspension ------------------------------ */

test('suspension: login 403, tokens 403, hidden everywhere; unsuspend restores', async () => {
  const city = 'Suspendville';
  const bad = await person({ city });
  const friend = await person({ city });
  const third = await person({ city });
  const matchId = await matchUp(bad, friend);
  assert.equal((await call(`/api/public/preview?city=${city}`)).data.people.length, 3);

  assert.equal(suspendUser(bad.id), 'suspended');
  assert.equal(suspendUser(bad.id), 'already');
  assert.equal(suspendUser(999999), 'missing');

  const login = await call('/api/auth/login', { method: 'POST', body: { email: bad.email, password: 'password1' } });
  assert.deepEqual([login.status, login.data.error], [403, SUSPENDED]);
  assert.equal(login.data.token, undefined);
  const wrong = await call('/api/auth/login', { method: 'POST', body: { email: bad.email, password: 'nope-nope' } });
  assert.equal(wrong.status, 401, 'a wrong password does not reveal the suspension');
  for (const p of ['/api/me', '/api/listings', '/api/requests', '/api/matches', '/api/me/export']) {
    const r = await call(p, { token: bad.token });
    assert.deepEqual([r.status, r.data.error], [403, SUSPENDED], p);
  }

  const disc = (await call('/api/listings', { token: third.token })).data.results.map((r) => r.owner.id);
  assert.equal(disc.includes(bad.id), false, 'not in Browse');
  assert.equal(disc.includes(friend.id), true);
  assert.equal((await call(`/api/users/${bad.id}`, { token: third.token })).status, 404);
  assert.equal((await call(`/api/users/${bad.id}`, { token: friend.token })).status, 404, 'hidden from matches too');
  assert.equal((await call('/api/matches', { token: friend.token })).data.matches.length, 0);
  assert.equal((await call(`/api/matches/${matchId}`, { token: friend.token })).status, 404);
  assert.equal((await say(friend.token, matchId, 'hi')).status, 404);
  const preview = await call(`/api/public/preview?city=${city}`);
  assert.equal(preview.data.cities.some((c) => c.city === city), false, 'city drops below 3 people');

  // A report can still be filed and still copies the chat.
  await say(bad.token, matchId, 'never sent'); // refused (403), so nothing to copy from bad
  await call('/api/reports', { method: 'POST', token: friend.token, body: { userId: bad.id, reason: 'harassment', matchId } });
  assert.equal(db.prepare('SELECT match_id FROM reports WHERE reporter_id = ?').get(friend.id).match_id, matchId);
  assert.match(formatOpenReports(), /\(suspended\)/);

  assert.equal(unsuspendUser(bad.id), 'unsuspended');
  assert.equal(unsuspendUser(bad.id), 'not_suspended');
  assert.equal((await call('/api/me', { token: bad.token })).status, 200);
  assert.equal((await call('/api/matches', { token: friend.token })).data.matches.length, 1);
  assert.equal((await call('/api/auth/login', { method: 'POST', body: { email: bad.email, password: 'password1' } })).status, 200);
});

/* ---------------------------- D6: rate limits ------------------------------ */

test('TRUST_PROXY parsing', () => {
  assert.equal(parseTrustProxy(undefined), undefined);
  assert.equal(parseTrustProxy(''), undefined);
  assert.equal(parseTrustProxy('1'), 1);
  assert.equal(parseTrustProxy('true'), true);
  assert.equal(parseTrustProxy('loopback'), 'loopback');
});

test('login: over-long email is 400 and never reaches the limiter', async () => {
  const email = `${'a'.repeat(250)}@x.io`; // 255 chars
  const r = await call('/api/auth/login', { method: 'POST', ip: '10.9.0.1', body: { email, password: 'whatever1' } });
  assert.equal(r.status, 400);
  assert.equal(limits.failedLoginIp.size + limits.failedLogin.size + limits.failedLoginEmail.size, 0);
  const reg = await call('/api/auth/register', { method: 'POST', body: { email, password: 'password1', name: 'X', acceptTerms: true } });
  assert.equal(reg.status, 400);
});

test('login: per-IP limit of 30 failures across any emails', async () => {
  const ip = '10.20.0.1';
  for (let i = 0; i < 30; i += 1) {
    assert.equal((await call('/api/auth/login', { method: 'POST', ip, body: { email: `nobody${i}@x.io`, password: 'wrong-pass' } })).status, 401);
  }
  assert.equal((await call('/api/auth/login', { method: 'POST', ip, body: { email: 'fresh@x.io', password: 'wrong-pass' } })).status, 429);
  assert.equal((await call('/api/auth/login', { method: 'POST', ip: '10.20.0.2', body: { email: 'fresh@x.io', password: 'wrong-pass' } })).status, 401, 'other IPs unaffected');
});

test('login: a locked IP+email does not lock the owner out elsewhere, until the per-email cap', async () => {
  const me = await person();
  const login = (ip, password) => call('/api/auth/login', { method: 'POST', ip, body: { email: me.email, password } });
  for (let i = 0; i < 10; i += 1) assert.equal((await login('10.30.0.1', 'wrong-pass')).status, 401);
  assert.equal((await login('10.30.0.1', 'password1')).status, 429, 'that IP + email is locked');
  assert.equal((await login('10.30.0.2', 'password1')).status, 200, 'the owner can still log in from another network');

  // Spread 50 failures over 5 IPs: the account is now locked from everywhere.
  resetRateLimits();
  for (let ipN = 1; ipN <= 5; ipN += 1) {
    for (let i = 0; i < 10; i += 1) assert.equal((await login(`10.31.0.${ipN}`, 'wrong-pass')).status, 401);
  }
  assert.equal((await login('10.31.0.99', 'password1')).status, 429, 'per-email cap reached');
});

test('limiter: sweep removes expired windows; the entry cap drops the oldest key', () => {
  const l = createLimiter({ windowMs: 1000, max: 5, maxEntries: 3 });
  l.hit('a', 0); l.hit('b', 0); l.hit('c', 0);
  l.hit('d', 0);
  assert.equal(l.size, 3);
  assert.equal(l.isLimited('a', 0), false);
  l.hit('b', 0); l.hit('b', 0); l.hit('b', 0); l.hit('b', 0);
  assert.equal(l.isLimited('b', 10), true, 'existing keys still count');
  l.sweep(2000);
  assert.equal(l.size, 0);
  l.hit('e', 0); l.undo('e', 0);
  assert.equal(l.consume('e', 0), true);
  l.stop();
});

test('DELETE /api/me: 5 wrong passwords per account, then 429 even with the right one', async () => {
  const me = await person();
  const other = await person();
  const del = (token, password) => call('/api/me', { method: 'DELETE', token, body: { password, confirm: 'DELETE' } });
  for (let i = 0; i < 5; i += 1) assert.equal((await del(me.token, 'wrong-pass')).status, 401);
  assert.equal((await del(me.token, 'password1')).status, 429);
  assert.equal((await del(other.token, 'wrong-pass')).status, 401, 'per account');

  // Success clears the count (4 wrong + right works).
  resetRateLimits();
  for (let i = 0; i < 4; i += 1) assert.equal((await del(me.token, 'wrong-pass')).status, 401);
  assert.equal((await del(me.token, 'password1')).status, 200);
});

/* ----------------------- D9: accounts still in setup ----------------------- */

test('accounts that have not finished setup can export and delete', async () => {
  const me = await person({}, { onboard: false });
  const exp = await call('/api/me/export', { token: me.token });
  assert.equal(exp.status, 200);
  assert.equal(exp.data.profile.onboarded, false);
  assert.equal((await call('/api/me', { method: 'DELETE', token: me.token, body: { password: 'password1', confirm: 'DELETE' } })).status, 200);
});

/* -------------------------- D7: photo link rotation ------------------------ */

const filenames = (id) => db.prepare('SELECT filename FROM photos WHERE user_id = ? ORDER BY id').all(id).map((p) => p.filename);

test('photos: switching to "matches only" renames the files; old links 404; private cache header', async () => {
  const owner = await person();
  const url = (await upload(owner.token)).data.photos[0].url;
  const first = await fetch(origin + url);
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('cache-control'), 'private, max-age=3600');

  const set = await call('/api/me', { method: 'PUT', token: owner.token, body: { photoVisibility: 'matches' } });
  const newUrl = set.data.user.photos[0].url;
  assert.notEqual(newUrl, url);
  assert.equal((await fetch(origin + url)).status, 404, 'old link stops working');
  assert.equal((await fetch(origin + newUrl)).status, 200);

  // Saving the same setting again does not rename.
  await call('/api/me', { method: 'PUT', token: owner.token, body: { photoVisibility: 'matches', bio: 'x' } });
  assert.equal((await call('/api/me', { token: owner.token })).data.user.photos[0].url, newUrl);
});

test('photos: a "matches only" user\'s files are renamed when a match ends (unmatch, block, deletion)', async () => {
  const owner = await person();
  await upload(owner.token);
  await call('/api/me', { method: 'PUT', token: owner.token, body: { photoVisibility: 'matches' } });
  const open = await person(); // "everyone" photos are never renamed
  await upload(open.token);

  // Unmatch (by the other side).
  const m1 = await person();
  let id = await matchUp(owner, m1);
  let before = filenames(owner.id);
  const openBefore = await matchUp(open, m1).then(() => filenames(open.id));
  assert.equal((await call(`/api/matches/${id}`, { method: 'DELETE', token: m1.token })).status, 200);
  assert.notDeepEqual(filenames(owner.id), before, 'unmatch');
  assert.ok(fs.existsSync(path.join(uploadDir, filenames(owner.id)[0])), 'renamed file exists');

  // Block (by the owner).
  const m2 = await person();
  await matchUp(owner, m2);
  before = filenames(owner.id);
  await call('/api/blocks', { method: 'POST', token: owner.token, body: { userId: m2.id } });
  assert.notDeepEqual(filenames(owner.id), before, 'block');

  // Report and block.
  const m3 = await person();
  id = await matchUp(owner, m3);
  before = filenames(owner.id);
  await call('/api/reports', { method: 'POST', token: m3.token, body: { userId: owner.id, reason: 'scam', block: true, matchId: id } });
  assert.notDeepEqual(filenames(owner.id), before, 'report and block');

  // The other side deletes their account.
  const m4 = await person();
  await matchUp(owner, m4);
  before = filenames(owner.id);
  await call('/api/me', { method: 'DELETE', token: m4.token, body: { password: 'password1', confirm: 'DELETE' } });
  assert.notDeepEqual(filenames(owner.id), before, 'account deletion');

  assert.deepEqual(filenames(open.id), openBefore, '"everyone" photos keep their names');
});

/* ---------------------- D8: match:removed reaches both --------------------- */

function connect(token) {
  return new Promise((resolve, reject) => {
    const s = ioClient(origin, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}
const nextEvent = (s, event, ms = 2000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`no ${event}`)), ms);
  s.once(event, (p) => { clearTimeout(t); resolve(p); });
});

test('match:removed is sent to both people on block and on unmatch; suspended sockets are refused', async () => {
  const a = await person();
  const b = await person();
  const sa = await connect(a.token);
  const sb = await connect(b.token);
  try {
    let matchId = await matchUp(a, b);
    let both = Promise.all([nextEvent(sa, 'match:removed'), nextEvent(sb, 'match:removed')]);
    await call('/api/blocks', { method: 'POST', token: a.token, body: { userId: b.id } });
    assert.deepEqual(await both, [{ matchId }, { matchId }], 'block: blocker and blocked');

    const c = await person();
    const sc = await connect(c.token);
    try {
      matchId = await matchUp(a, c);
      both = Promise.all([nextEvent(sa, 'match:removed'), nextEvent(sc, 'match:removed')]);
      await call(`/api/matches/${matchId}`, { method: 'DELETE', token: a.token });
      assert.deepEqual(await both, [{ matchId }, { matchId }], 'unmatch: both sides');
    } finally { sc.close(); }

    suspendUser(b.id);
    await assert.rejects(connect(b.token), /unauthorized/);
    unsuspendUser(b.id);
  } finally {
    sa.close();
    sb.close();
  }
});
