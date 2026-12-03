// Trust & safety: terms consent, reports, photo privacy, data export, account deletion, rate limits.
import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roomie-safety-'));
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = uploadDir;
const { createServer } = await import('../src/app.js');
const { db } = await import('../src/db.js');
const { TERMS_VERSION } = await import('../src/policy.js');
const { QUESTIONS } = await import('../src/questions.js');
const { createLimiter, resetRateLimits } = await import('../src/rateLimit.js');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

let server;
let base;
before(async () => {
  ({ server } = createServer());
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(uploadDir, { recursive: true, force: true });
});
// Each test starts with fresh counters so limits never leak between tests.
beforeEach(() => resetRateLimits());

async function call(p, { method = 'GET', body, token, form } = {}) {
  const res = await fetch(base + p, {
    method,
    headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, data, headers: res.headers, text };
}
const upload = (token, buf) => {
  const form = new FormData();
  form.append('photo', new Blob([buf], { type: 'image/png' }), 'x.png');
  return call('/api/me/photos', { method: 'POST', token, form });
};
const profile = () => ({
  age: 22, gender: 'female', city: 'Dehradun', budgetMin: 5000, budgetMax: 9000, housing: 'either', genderPref: 'any',
  answers: Object.fromEntries(QUESTIONS.map((q) => [q.id, { value: 0, importance: 2 }])),
});
/** Registers and onboards a user; returns { id, token, email }. */
async function person(email) {
  const r = await call('/api/auth/register', { method: 'POST', body: { email, password: 'password1', name: email.split('@')[0], acceptTerms: true } });
  assert.equal(r.status, 201, `register ${email}`);
  await call('/api/me', { method: 'PUT', token: r.data.token, body: profile() });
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

/* ---------------------------------- meta ----------------------------------- */

test('meta lists report reasons, photo visibility options and the terms version', async () => {
  const { data } = await call('/api/meta');
  assert.equal(data.termsVersion, TERMS_VERSION);
  assert.deepEqual(data.reportReasons.map((r) => r.id), ['fake_profile', 'scam', 'harassment', 'inappropriate', 'discrimination', 'underage', 'other']);
  assert.deepEqual(data.photoVisibilityOptions.map((o) => o.id), ['everyone', 'matches']);
});

/* ------------------------------ terms consent ------------------------------ */

test('register requires acceptTerms === true and records the version', async () => {
  const body = { email: 'terms@test.dev', password: 'password1', name: 'T' };
  for (const acceptTerms of [undefined, false, 'yes', 1]) {
    const r = await call('/api/auth/register', { method: 'POST', body: { ...body, acceptTerms } });
    assert.equal(r.status, 400, `acceptTerms=${acceptTerms}`);
    assert.equal(r.data.error, 'Please confirm you are 18+ and accept the Terms and Privacy Policy');
  }
  const ok = await call('/api/auth/register', { method: 'POST', body: { ...body, acceptTerms: true } });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.user.termsVersion, TERMS_VERSION);
  assert.ok(!Number.isNaN(Date.parse(ok.data.user.termsAcceptedAt)));
  assert.equal(ok.data.user.photoVisibility, 'everyone');
  const login = await call('/api/auth/login', { method: 'POST', body: { email: body.email, password: body.password } });
  assert.equal(login.data.user.termsVersion, TERMS_VERSION);
});

test('the server and client terms versions match', () => {
  const site = fs.readFileSync(new URL('../../client/src/site.js', import.meta.url), 'utf8');
  assert.match(site, new RegExp(`termsVersion: '${TERMS_VERSION}'`), 'bump SITE.termsVersion in client/src/site.js together with policy.js');
});

test('members who accepted an older version can accept the current one, and only the current one', async () => {
  const reg = await call('/api/auth/register', { method: 'POST', body: { email: 'reaccept@test.dev', password: 'password1', name: 'R', acceptTerms: true } });
  const { token } = reg.data;
  const id = reg.data.user.id;
  db.prepare("UPDATE users SET terms_version = '2000-01-01' WHERE id = ?").run(id);
  assert.equal((await call('/api/me', { token })).data.user.termsVersion, '2000-01-01');

  assert.equal((await call('/api/me/accept-terms', { method: 'POST', token })).status, 409, 'no version sent');
  const stale = await call('/api/me/accept-terms', { method: 'POST', token, body: { version: '2000-01-01' } });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.termsVersion, TERMS_VERSION);
  assert.equal((await call('/api/me/accept-terms', { method: 'POST', body: { version: TERMS_VERSION } })).status, 401, 'needs login');

  const ok = await call('/api/me/accept-terms', { method: 'POST', token, body: { version: TERMS_VERSION } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.termsVersion, TERMS_VERSION);
  assert.ok(Date.now() - Date.parse(ok.data.user.termsAcceptedAt) < 60_000);
});

/* --------------------------------- reports --------------------------------- */

test('reports: validation, self-report, duplicate, block removes the match', async () => {
  const a = await person('rep-a@test.dev');
  const b = await person('rep-b@test.dev');
  const matchId = await matchUp(a, b);
  const report = (token, body) => call('/api/reports', { method: 'POST', token, body });

  assert.equal((await call('/api/reports', { method: 'POST', body: { userId: b.id, reason: 'scam' } })).status, 401);
  assert.equal((await report(a.token, { userId: a.id, reason: 'scam' })).status, 400, 'self-report');
  assert.equal((await report(a.token, { userId: String(b.id), reason: 'scam' })).status, 400, 'userId must be a number');
  assert.equal((await report(a.token, { userId: b.id, reason: 'rude' })).status, 400, 'unknown reason');
  assert.equal((await report(a.token, { userId: b.id, reason: 'other' })).status, 400, '"other" needs details');
  assert.equal((await report(a.token, { userId: b.id, reason: 'other', details: '   ' })).status, 400);
  assert.equal((await report(a.token, { userId: b.id, reason: 'scam', details: 'x'.repeat(1001) })).status, 400, 'details too long');
  assert.equal((await report(a.token, { userId: b.id, reason: 'scam', block: 'yes' })).status, 400);
  assert.equal((await report(a.token, { userId: 999999, reason: 'scam' })).status, 404);

  const first = await report(a.token, { userId: b.id, reason: 'scam', details: ' Asked for a deposit ', matchId });
  assert.equal(first.status, 201);
  assert.deepEqual(first.data, { ok: true, blocked: false });
  const row = db.prepare('SELECT * FROM reports WHERE reporter_id = ?').get(a.id);
  assert.equal(row.details, 'Asked for a deposit');
  assert.equal(row.match_id, matchId);
  assert.equal(row.status, 'open');
  assert.equal((await call('/api/matches', { token: a.token })).data.matches.length, 1, 'report alone keeps the match');

  const dup = await report(a.token, { userId: b.id, reason: 'harassment', block: true });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.error, "You've already reported this person. We'll look at your earlier report.");
  assert.equal((await call('/api/matches', { token: a.token })).data.matches.length, 1, 'a rejected report does not block');

  // B reports A and blocks in the same step: the match is gone for both.
  const both = await report(b.token, { userId: a.id, reason: 'harassment', block: true, matchId: 12345 });
  assert.deepEqual([both.status, both.data.blocked], [201, true]);
  assert.equal(db.prepare('SELECT match_id FROM reports WHERE reporter_id = ?').get(b.id).match_id, null, 'foreign match id dropped');
  assert.equal((await call('/api/matches', { token: a.token })).data.matches.length, 0);
  assert.equal((await call('/api/matches', { token: b.token })).data.matches.length, 0);
  assert.equal((await call(`/api/users/${b.id}`, { token: a.token })).status, 404);

  // Once a report is handled, the same person can be reported again.
  db.prepare("UPDATE reports SET status = 'closed' WHERE reporter_id = ?").run(a.id);
  assert.equal((await report(a.token, { userId: b.id, reason: 'harassment' })).status, 201);
});

test('reports are rate limited per user', async () => {
  const me = await person('rep-limit@test.dev');
  const targets = [];
  for (let i = 0; i < 11; i += 1) targets.push(await person(`target${i}@test.dev`));
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await call('/api/reports', { method: 'POST', token: me.token, body: { userId: targets[i].id, reason: 'fake_profile' } })).status, 201);
  }
  const over = await call('/api/reports', { method: 'POST', token: me.token, body: { userId: targets[10].id, reason: 'fake_profile' } });
  assert.equal(over.status, 429);
  assert.equal(over.data.error, 'Too many attempts. Please wait a few minutes and try again.');
});

/* ------------------------------ photo privacy ------------------------------ */

test('photo privacy: "matches only" hides photos from non-matches everywhere', async () => {
  const owner = await person('pv-owner@test.dev');
  const matched = await person('pv-match@test.dev');
  const stranger = await person('pv-stranger@test.dev');
  await upload(owner.token, PNG);

  assert.equal((await call('/api/me', { method: 'PUT', token: owner.token, body: { photoVisibility: 'friends' } })).status, 400);
  const set = await call('/api/me', { method: 'PUT', token: owner.token, body: { photoVisibility: 'matches' } });
  assert.equal(set.data.user.photoVisibility, 'matches');
  assert.equal(set.data.user.photos.length, 1, 'you always see your own photos');

  const noLeak = (u) => {
    assert.equal(u.photoVisibility, undefined, 'the setting itself is private');
    assert.equal(u.termsVersion, undefined);
    assert.equal(u.termsAcceptedAt, undefined);
  };

  // A stranger: browse and profile both hide the photos.
  const card = (await call('/api/listings', { token: stranger.token })).data.results.find((r) => r.owner.id === owner.id).owner;
  assert.deepEqual([card.photos, card.photosHidden], [[], true]);
  noLeak(card);
  const prof = (await call(`/api/users/${owner.id}`, { token: stranger.token })).data.user;
  assert.deepEqual([prof.photos, prof.photosHidden], [[], true]);
  noLeak(prof);

  // A match sees them in every view.
  const matchId = await matchUp(owner, matched);
  const viaProfile = (await call(`/api/users/${owner.id}`, { token: matched.token })).data.user;
  assert.deepEqual([viaProfile.photos.length, viaProfile.photosHidden], [1, false]);
  noLeak(viaProfile);
  const viaList = (await call('/api/matches', { token: matched.token })).data.matches[0].user;
  assert.deepEqual([viaList.photos.length, viaList.photosHidden], [1, false]);
  noLeak(viaList);
  const viaMatch = (await call(`/api/matches/${matchId}`, { token: matched.token })).data.user;
  assert.deepEqual([viaMatch.photos.length, viaMatch.photosHidden], [1, false]);

  // The stranger still can't, and nothing in the response mentions the file.
  const again = await call(`/api/users/${owner.id}`, { token: stranger.token });
  const url = set.data.user.photos[0].url;
  assert.equal(again.text.includes(url), false);

  // Back to "everyone": the stranger sees the photo, flagged as not hidden.
  await call('/api/me', { method: 'PUT', token: owner.token, body: { photoVisibility: 'everyone' } });
  const open = (await call(`/api/users/${owner.id}`, { token: stranger.token })).data.user;
  assert.deepEqual([open.photos.length, open.photosHidden], [1, false]);
  noLeak(open);
});

/* ------------------------------- data export ------------------------------- */

test('export contains your own data only', async () => {
  const a = await person('exp-a@test.dev');
  const b = await person('exp-b@test.dev');
  const c = await person('exp-c@test.dev');
  await upload(a.token, PNG);
  const matchId = await matchUp(a, b);
  await call(`/api/matches/${matchId}/messages`, { method: 'POST', token: a.token, body: { body: 'Hello from A' } });
  await call(`/api/matches/${matchId}/messages`, { method: 'POST', token: b.token, body: { body: 'Secret reply from B' } });
  await call('/api/reports', { method: 'POST', token: a.token, body: { userId: c.id, reason: 'other', details: 'Odd messages', block: true } });

  assert.equal((await call('/api/me/export')).status, 401);
  const res = await call('/api/me/export', { token: a.token });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /attachment; filename="roomie-data\.json"/);
  const d = res.data;
  assert.equal(d.profile.email, 'exp-a@test.dev');
  assert.equal(d.photos.length, 1);
  assert.deepEqual(d.requestsSent.map((r) => [r.toUserId, r.status]), [[b.id, 'accepted']]);
  assert.equal(d.listing.userId, a.id, 'your listing is included');
  assert.deepEqual(d.matches.map((m) => [m.matchId, m.withUserId]), [[matchId, b.id]]);
  assert.deepEqual(d.messagesSent.map((m) => m.body), ['Hello from A']);
  assert.deepEqual(d.reportsFiled.map((r) => [r.reason, r.details, r.status]), [['other', 'Odd messages', 'open']]);
  assert.deepEqual(d.blocks.map((x) => x.blockedId), [c.id]);
  assert.ok(d.exportedAt);

  assert.equal(res.text.includes('password'), false, 'no password hash');
  assert.equal(res.text.includes('$2'), false, 'no bcrypt hash');
  assert.equal(res.text.includes('exp-b@test.dev'), false, "no other people's emails");
  assert.equal(res.text.includes('Secret reply from B'), false, "no other people's messages");
});

/* ----------------------------- account deletion ---------------------------- */

test('delete account: confirmation, password, cascade, files, reports kept', async () => {
  const gone = await person('del-gone@test.dev');
  const friend = await person('del-friend@test.dev');
  const reporter = await person('del-reporter@test.dev');
  const victim = await person('del-victim@test.dev');

  const photo = (await upload(gone.token, PNG)).data.photos[0];
  const file = path.join(uploadDir, path.basename(photo.url));
  assert.ok(fs.existsSync(file));
  const matchId = await matchUp(gone, friend);
  await call(`/api/matches/${matchId}/messages`, { method: 'POST', token: gone.token, body: { body: 'hi' } });
  await call('/api/reports', { method: 'POST', token: reporter.token, body: { userId: gone.id, reason: 'scam', details: 'Wanted money upfront' } });
  await call('/api/reports', { method: 'POST', token: gone.token, body: { userId: victim.id, reason: 'fake_profile' } });

  const del = (body, token = gone.token) => call('/api/me', { method: 'DELETE', token, body });
  assert.equal((await del({ password: 'password1' })).status, 400, 'must type DELETE');
  assert.equal((await del({ password: 'password1', confirm: 'delete' })).status, 400);
  const wrong = await del({ password: 'nope-nope', confirm: 'DELETE' });
  assert.deepEqual([wrong.status, wrong.data.error], [401, 'Password is incorrect']);
  assert.equal((await call('/api/me', { token: gone.token })).status, 200, 'still there after failed attempts');

  const ok = await del({ password: 'password1', confirm: 'DELETE' });
  assert.deepEqual([ok.status, ok.data], [200, { ok: true }]);

  assert.equal(db.prepare('SELECT 1 FROM users WHERE id = ?').get(gone.id), undefined);
  assert.equal(fs.existsSync(file), false, 'photo file removed');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM photos WHERE user_id = ?').get(gone.id).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM messages WHERE sender_id = ?').get(gone.id).n, 0);
  assert.equal((await call('/api/matches', { token: friend.token })).data.matches.length, 0, 'former match no longer listed');
  assert.equal((await call(`/api/matches/${matchId}`, { token: friend.token })).status, 404);

  const kept = db.prepare('SELECT * FROM reports WHERE reporter_id = ?').get(reporter.id);
  assert.equal(kept.reported_id, null, 'report about the deleted user is kept, unlinked');
  assert.equal(kept.details, 'Wanted money upfront');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ?').get(gone.id).n, 0, 'reports they filed are deleted');

  // The old token no longer works, and the email can't log in.
  assert.equal((await call('/api/me', { token: gone.token })).status, 401);
  assert.equal((await call('/api/me/export', { token: gone.token })).status, 401);
  const login = await call('/api/auth/login', { method: 'POST', body: { email: gone.email, password: 'password1' } });
  assert.equal(login.status, 401);
});

/* ------------------------------- rate limits ------------------------------- */

test('failed logins are limited per IP + email; success resets the count', async () => {
  await person('rl@test.dev');
  const login = (password, email = 'rl@test.dev') => call('/api/auth/login', { method: 'POST', body: { email, password } });

  for (let i = 0; i < 9; i += 1) assert.equal((await login('wrong-pass')).status, 401);
  assert.equal((await login('password1')).status, 200, 'a correct password resets the counter');
  for (let i = 0; i < 10; i += 1) assert.equal((await login('wrong-pass')).status, 401);
  const blocked = await login('password1');
  assert.equal(blocked.status, 429, 'locked even with the right password');
  assert.equal(blocked.data.error, 'Too many attempts. Please wait a few minutes and try again.');
  assert.equal((await login('whatever', 'other@test.dev')).status, 401, 'other emails are unaffected');
});

test('registrations and messages are rate limited', async () => {
  // 20 registrations per hour per IP (invalid attempts count too).
  for (let i = 0; i < 20; i += 1) {
    assert.equal((await call('/api/auth/register', { method: 'POST', body: { email: 'bad' } })).status, 400);
  }
  assert.equal((await call('/api/auth/register', { method: 'POST', body: { email: 'bad' } })).status, 429);

  resetRateLimits();
  const a = await person('msg-a@test.dev');
  const b = await person('msg-b@test.dev');
  const matchId = await matchUp(a, b);
  for (let i = 0; i < 40; i += 1) {
    assert.equal((await call(`/api/matches/${matchId}/messages`, { method: 'POST', token: a.token, body: { body: `m${i}` } })).status, 201);
  }
  assert.equal((await call(`/api/matches/${matchId}/messages`, { method: 'POST', token: a.token, body: { body: 'one more' } })).status, 429);
  assert.equal((await call(`/api/matches/${matchId}/messages`, { method: 'POST', token: b.token, body: { body: 'B is fine' } })).status, 201);
});

test('limiter windows expire', () => {
  const l = createLimiter({ windowMs: 1000, max: 2 });
  assert.equal(l.consume('k', 0), true);
  assert.equal(l.consume('k', 10), true);
  assert.equal(l.consume('k', 20), false);
  assert.equal(l.consume('other', 20), true, 'keys are independent');
  assert.equal(l.consume('k', 1001), true, 'new window');
});
