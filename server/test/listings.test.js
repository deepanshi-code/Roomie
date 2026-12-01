import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'roomie-listings-'));
const { createServer } = await import('../src/app.js');
const { QUESTIONS } = await import('../src/questions.js');
const { db } = await import('../src/db.js');

let server;
let base;
before(async () => {
  ({ server } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => new Promise((resolve) => server.close(resolve)));

async function call(p, { method = 'GET', body, token, form } = {}) {
  const res = await fetch(base + p, {
    method,
    headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const answers = () => Object.fromEntries(QUESTIONS.map((q) => [q.id, { value: 0, importance: 2 }]));
const profile = (extra = {}) => ({
  age: 22, gender: 'female', city: 'Dehradun', budgetMin: 5000, budgetMax: 9000, housing: 'either', genderPref: 'any',
  interests: ['Music'], answers: answers(), ...extra,
});
let n = 0;
async function person(extra) {
  n += 1;
  const r = await call('/auth/register', { method: 'POST', body: { email: `l${n}@test.dev`, password: 'password1', name: `Person ${n}`, acceptTerms: true } });
  await call('/me', { method: 'PUT', token: r.data.token, body: profile(extra) });
  return { id: r.data.user.id, token: r.data.token };
}
const listingOf = async (p) => (await call('/me/listing', { token: p.token })).data.listing;
const send = (from, listingId, note) => call('/requests', { method: 'POST', token: from.token, body: { listingId, note } });

test('a room listing starts paused and can only go live with a rent', async () => {
  const host = await person({ housing: 'have_room' });
  const l = await listingOf(host);
  assert.deepEqual([l.kind, l.status], ['room', 'paused']);
  const seeker = await person();
  assert.equal((await call('/listings', { token: seeker.token })).data.results.some((r) => r.owner.id === host.id), false, 'paused rooms are not listed');

  const noRent = await call('/me/listing', { method: 'PUT', token: host.token, body: { status: 'active' } });
  assert.equal(noRent.status, 400);
  const bad = await call('/me/listing', { method: 'PUT', token: host.token, body: { furnishing: 'palace' } });
  assert.equal(bad.status, 400);

  const live = await call('/me/listing', { method: 'PUT', token: host.token, body: {
    title: 'Private room in a 2 BHK', rent: 7000, deposit: 14000, flatType: '2bhk', furnishing: 'semi', household: 'female',
    flatmates: 1, roomType: 'private', amenities: ['wifi', 'fridge', 'teleporter'], status: 'active',
  } });
  assert.equal(live.status, 200);
  assert.deepEqual(live.data.listing.amenities, ['wifi', 'fridge'], 'unknown amenities are dropped');
  const seen = (await call('/listings?kind=room', { token: seeker.token })).data.results.find((r) => r.owner.id === host.id);
  assert.equal(seen.listing.rent, 7000);
  assert.equal((await call('/listings?kind=room&maxRent=6000', { token: seeker.token })).data.results.some((r) => r.owner.id === host.id), false, 'rent filter');
  assert.equal((await call('/listings?kind=seeking', { token: seeker.token })).data.results.some((r) => r.owner.id === host.id), false, 'kind filter');

  // Room photos: real images only, owner only.
  const form = new FormData();
  form.append('photo', new Blob([PNG], { type: 'image/png' }), 'room.png');
  const up = await call('/me/listing/photos', { method: 'POST', token: host.token, form });
  assert.equal(up.status, 201);
  assert.equal(up.data.listing.photos.length, 1);
  assert.equal((await call(`/me/listing/photos/${up.data.listing.photos[0].id}`, { method: 'DELETE', token: seeker.token })).status, 404);
});

test('requests: decline blocks re-sending for 30 days, withdraw works, ineligible people get 404', async () => {
  const a = await person();
  const b = await person();
  const bl = await listingOf(b);

  const r1 = await send(a, bl.id, 'x'.repeat(301));
  assert.equal(r1.status, 400, 'note too long');
  const r2 = await send(a, bl.id, 'Hello');
  assert.equal(r2.status, 201);
  // b can't send one back while a's is waiting.
  assert.equal((await send(b, (await listingOf(a)).id)).status, 409);

  assert.equal((await call(`/requests/${r2.data.request.id}/withdraw`, { method: 'POST', token: b.token })).status, 404, 'only the sender withdraws');
  assert.equal((await call(`/requests/${r2.data.request.id}/withdraw`, { method: 'POST', token: a.token })).status, 200);
  assert.equal((await call('/requests', { token: b.token })).data.pendingReceived, 0, 'withdrawn requests disappear');

  const r3 = await send(a, bl.id, 'Trying again');
  assert.equal((await call(`/requests/${r3.data.request.id}/decline`, { method: 'POST', token: b.token })).status, 200);
  assert.equal((await call(`/requests/${r3.data.request.id}/accept`, { method: 'POST', token: b.token })).status, 409, 'already answered');
  const again = await send(a, bl.id, 'Please?');
  assert.equal(again.status, 409, 'declined: wait 30 days');
  assert.equal((await call(`/listings/${bl.id}`, { token: a.token })).data.relation.status, 'declined');

  // After 30 days it is allowed again.
  db.prepare("UPDATE requests SET responded_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-31 days') WHERE id = ?").run(r3.data.request.id);
  assert.equal((await send(a, bl.id, 'Hi again')).status, 201);

  // Someone in another city can't see or request the listing.
  const far = await person({ city: 'Pune' });
  assert.equal((await call(`/listings/${bl.id}`, { token: far.token })).status, 404);
  assert.equal((await send(far, bl.id, 'Hi')).status, 404);
  // Blocking hides it too.
  const c = await person();
  await call('/blocks', { method: 'POST', token: b.token, body: { userId: c.id } });
  assert.equal((await send(c, bl.id)).status, 404);
});

test('save and hide listings', async () => {
  const a = await person();
  const b = await person();
  const bl = await listingOf(b);
  assert.equal((await call(`/listings/${bl.id}/save`, { method: 'POST', token: a.token })).status, 200);
  assert.deepEqual((await call('/saved', { token: a.token })).data.results.map((r) => r.listing.id), [bl.id]);
  assert.equal((await call(`/listings/${bl.id}`, { token: a.token })).data.saved, true);

  assert.equal((await call(`/listings/${bl.id}/hide`, { method: 'POST', token: a.token })).status, 200);
  assert.equal((await call('/listings', { token: a.token })).data.results.some((r) => r.listing.id === bl.id), false, 'hidden from browse');
  assert.equal((await call('/saved', { token: a.token })).data.results.length, 0, 'hiding also unsaves');
});

test('ending a connection hides their listing; deleting an account removes listing photos', async () => {
  const a = await person();
  const b = await person();
  const bl = await listingOf(b);
  const r = await send(a, bl.id);
  const { data: { matchId } } = await call(`/requests/${r.data.request.id}/accept`, { method: 'POST', token: b.token });
  assert.equal((await call(`/matches/${matchId}`, { method: 'DELETE', token: a.token })).status, 200);
  assert.equal((await call('/listings', { token: a.token })).data.results.some((x) => x.listing.id === bl.id), false);

  const form = new FormData();
  form.append('photo', new Blob([PNG], { type: 'image/png' }), 'room.png');
  const up = await call('/me/listing/photos', { method: 'POST', token: b.token, form });
  const file = path.join(process.env.UPLOAD_DIR, path.basename(up.data.listing.photos[0].url));
  assert.equal(fs.existsSync(file), true);
  const del = await call('/me', { method: 'DELETE', token: b.token, body: { password: 'password1', confirm: 'DELETE' } });
  assert.equal(del.status, 200);
  assert.equal(fs.existsSync(file), false, 'room photo file removed');
});
