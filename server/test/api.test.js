import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
const { createServer } = await import('../src/app.js');
const { QUESTIONS } = await import('../src/questions.js');

let server;
let base;

before(async () => {
  ({ server } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => new Promise((resolve) => server.close(resolve)));

async function call(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

const fullAnswers = () => Object.fromEntries(QUESTIONS.map((q) => [q.id, { value: 0, importance: 2 }]));
const profile = {
  age: 21, gender: 'female', city: 'Dehradun', budgetMin: 5000, budgetMax: 9000,
  housing: 'either', genderPref: 'any', interests: ['Music'], answers: fullAnswers(),
};

test('register → onboard → browse → request → accept → chat', async () => {
  const a = await call('/auth/register', { method: 'POST', body: { email: 'a@test.dev', password: 'password1', name: 'A', acceptTerms: true } });
  const b = await call('/auth/register', { method: 'POST', body: { email: 'b@test.dev', password: 'password1', name: 'B', acceptTerms: true } });
  assert.equal(a.status, 201);
  assert.equal(a.data.user.onboarded, false);

  const dup = await call('/auth/register', { method: 'POST', body: { email: 'A@test.dev', password: 'password1', name: 'A2', acceptTerms: true } });
  assert.equal(dup.status, 409, 'emails are case-insensitive');

  const badLogin = await call('/auth/login', { method: 'POST', body: { email: 'a@test.dev', password: 'nope' } });
  assert.equal(badLogin.status, 401);

  const ta = a.data.token;
  const tb = b.data.token;
  assert.equal((await call('/listings', { token: ta })).status, 400, 'must finish setup first');

  const upd = await call('/me', { method: 'PUT', token: ta, body: profile });
  assert.equal(upd.status, 200);
  assert.equal(upd.data.user.onboarded, true);
  await call('/me', { method: 'PUT', token: tb, body: profile });

  // Finishing setup creates a listing ("either" housing → looking for a room, live straight away).
  const bListing = (await call('/me/listing', { token: tb })).data.listing;
  assert.deepEqual([bListing.kind, bListing.status], ['seeking', 'active']);

  const browse = await call('/listings', { token: ta });
  assert.equal(browse.data.results.length, 1);
  assert.equal(browse.data.results[0].owner.id, b.data.user.id);
  assert.equal(browse.data.results[0].owner.email, undefined, 'email must not leak');
  assert.equal(browse.data.results[0].owner.answers, undefined, 'raw answers must not leak');
  assert.equal(browse.data.results[0].relation.status, 'none');

  // A sends a request with a note; a second one is refused while the first is waiting.
  const req1 = await call('/requests', { method: 'POST', token: ta, body: { listingId: bListing.id, note: '  Hi! Is it still free?  ' } });
  assert.equal(req1.status, 201);
  assert.equal(req1.data.request.note, 'Hi! Is it still free?');
  assert.equal((await call('/requests', { method: 'POST', token: ta, body: { listingId: bListing.id } })).status, 409);
  assert.equal((await call('/requests', { method: 'POST', token: ta, body: { listingId: (await call('/me/listing', { token: ta })).data.listing.id } })).status, 404, "can't request your own listing");

  const inbox = await call('/requests', { token: tb });
  assert.equal(inbox.data.pendingReceived, 1);
  assert.equal(inbox.data.received[0].user.id, a.data.user.id);
  assert.equal((await call(`/requests/${req1.data.request.id}/accept`, { method: 'POST', token: ta })).status, 404, 'only the recipient can accept');

  const accepted = await call(`/requests/${req1.data.request.id}/accept`, { method: 'POST', token: tb });
  assert.equal(accepted.status, 200);
  const { matchId } = accepted.data;
  assert.equal((await call(`/listings/${bListing.id}`, { token: ta })).data.relation.status, 'connected');
  assert.deepEqual((await call(`/matches/${matchId}/messages`, { token: tb })).data.messages.map((m) => m.body), ['Hi! Is it still free?'], 'the note opens the chat');

  const sent = await call(`/matches/${matchId}/messages`, { method: 'POST', token: ta, body: { body: '  Hi!  ' } });
  assert.equal(sent.status, 201);
  assert.equal(sent.data.message.body, 'Hi!');

  const msgs = await call(`/matches/${matchId}/messages`, { token: tb });
  assert.deepEqual(msgs.data.messages.map((m) => m.body), ['Hi! Is it still free?', 'Hi!']);

  const list = await call('/matches', { token: tb });
  assert.equal(list.data.matches[0].lastMessage.body, 'Hi!');

  // A third user cannot read the chat.
  const c = await call('/auth/register', { method: 'POST', body: { email: 'c@test.dev', password: 'password1', name: 'C', acceptTerms: true } });
  assert.equal((await call(`/matches/${matchId}/messages`, { token: c.data.token })).status, 404);

  // Blocking removes the match.
  assert.equal((await call('/blocks', { method: 'POST', token: tb, body: { userId: a.data.user.id } })).status, 200);
  assert.equal((await call('/matches', { token: ta })).data.matches.length, 0);
  assert.equal((await call(`/users/${b.data.user.id}`, { token: ta })).status, 404);
});

/** Make x and y connected the new way: x requests y's listing, y accepts. Returns the matchId. */
async function connect(x, y) {
  const listing = (await call('/me/listing', { token: y.token })).data.listing;
  const r = await call('/requests', { method: 'POST', token: x.token, body: { listingId: listing.id } });
  return (await call(`/requests/${r.data.request.id}/accept`, { method: 'POST', token: y.token })).data.matchId;
}

test('roommate agreement: generate → edit resets → both agree → stale version rejected', async () => {
  const mk = async (email) => {
    const r = await call('/auth/register', { method: 'POST', body: { email, password: 'password1', name: email[0].toUpperCase(), acceptTerms: true } });
    await call('/me', { method: 'PUT', token: r.data.token, body: profile });
    return r.data;
  };
  const x = await mk('x@test.dev');
  const y = await mk('y@test.dev');
  const matchId = await connect(x, y);

  const first = (await call(`/matches/${matchId}/agreement`, { token: x.token })).data.agreement;
  assert.ok(first.clauses.length >= 10);
  assert.equal(first.version, 1);
  assert.equal(first.agreedByMe, null);

  // X agrees; Y sees it as "agreed by them".
  await call(`/matches/${matchId}/agreement/agree`, { method: 'POST', token: x.token, body: { version: 1 } });
  const yView = (await call(`/matches/${matchId}/agreement`, { token: y.token })).data.agreement;
  assert.ok(yView.agreedByThem);
  assert.equal(yView.agreedByMe, null);

  // Y edits one clause, removes one, adds a custom rule → version bumps and X's agreement is cleared.
  const edited = yView.clauses.slice(1).map((c) => (c.id === 'dishes' ? { ...c, text: 'Dishes done before bed.' } : c));
  edited.push({ id: null, title: 'Plants', text: 'We take turns watering the plants.' });
  const put = await call(`/matches/${matchId}/agreement`, { method: 'PUT', token: y.token, body: { version: 1, clauses: edited } });
  assert.equal(put.status, 200);
  const v2 = put.data.agreement;
  assert.equal(v2.version, 2);
  assert.equal(v2.agreedByThem, null, 'edits clear earlier agreements');
  assert.equal(v2.clauses.length, yView.clauses.length);
  assert.equal(v2.clauses.find((c) => c.id === 'dishes').edited, true);
  assert.equal(v2.clauses.at(-1).status, 'custom');

  // X tries to agree to the old version → 409 with the latest version attached.
  const stale = await call(`/matches/${matchId}/agreement/agree`, { method: 'POST', token: x.token, body: { version: 1 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.agreement.version, 2);

  await call(`/matches/${matchId}/agreement/agree`, { method: 'POST', token: x.token, body: { version: 2 } });
  const done = (await call(`/matches/${matchId}/agreement/agree`, { method: 'POST', token: y.token, body: { version: 2 } })).data.agreement;
  assert.ok(done.agreedByMe && done.agreedByThem);

  // Validation + access control.
  const bad = await call(`/matches/${matchId}/agreement`, { method: 'PUT', token: y.token, body: { version: 2, clauses: [{ title: '', text: 'x' }] } });
  assert.equal(bad.status, 400);
  const outsider = await mk('z@test.dev');
  assert.equal((await call(`/matches/${matchId}/agreement`, { token: outsider.token })).status, 404);
});

test('profile validation rejects bad input', async () => {
  const r = await call('/auth/register', { method: 'POST', body: { email: 'v@test.dev', password: 'password1', name: 'V', acceptTerms: true } });
  const res = await call('/me', { method: 'PUT', token: r.data.token, body: { age: 12, budgetMin: 9000, budgetMax: 100 } });
  assert.equal(res.status, 400);
  assert.ok(res.data.errors.length >= 2);
  assert.equal((await call('/me', { token: 'garbage' })).status, 401);
});

test('hidden gender is never sent to others but still used for matching', async () => {
  const mk = async (email) => {
    const r = await call('/auth/register', { method: 'POST', body: { email, password: 'password1', name: email[0].toUpperCase(), acceptTerms: true } });
    return { id: r.data.user.id, token: r.data.token };
  };
  const h = await mk('hide@test.dev');
  const s = await mk('same@test.dev');
  await call('/me', { method: 'PUT', token: h.token, body: { ...profile, gender: 'female' } });
  await call('/me', { method: 'PUT', token: s.token, body: { ...profile, gender: 'female', genderPref: 'same' } });

  assert.equal((await call('/me', { method: 'PUT', token: h.token, body: { showGender: 'no' } })).status, 400);
  const hidden = await call('/me', { method: 'PUT', token: h.token, body: { showGender: false } });
  assert.equal(hidden.data.user.showGender, false);
  assert.equal(hidden.data.user.gender, 'female', 'you still see your own gender');

  const disc = await call('/listings', { token: s.token });
  const card = disc.data.results.find((r) => r.owner.id === h.id);
  assert.ok(card, '"same gender only" still matches on the hidden gender');
  assert.equal(card.owner.gender, null);
  assert.equal(card.owner.showGender, undefined, 'the setting itself is private');
  assert.equal((await call(`/users/${h.id}`, { token: s.token })).data.user.gender, null);

  const matchId = await connect(h, s);
  assert.ok(matchId);
  assert.equal((await call('/matches', { token: s.token })).data.matches[0].user.gender, null);
  assert.equal((await call(`/matches/${matchId}`, { token: s.token })).data.user.gender, null);

  await call('/me', { method: 'PUT', token: h.token, body: { showGender: true } });
  assert.equal((await call(`/users/${h.id}`, { token: s.token })).data.user.gender, 'female');
});

test('profile details and written prompts are validated and shown to others', async () => {
  const r = await call('/auth/register', { method: 'POST', body: { email: 'details@test.dev', password: 'password1', name: 'Dee Tails', acceptTerms: true } });
  const t = r.data.token;
  const ok = await call('/me', { method: 'PUT', token: t, body: {
    ...profile, hometown: '  Almora ', languages: ['Hindi', 'English', 'Klingon'], workStyle: 'hybrid', roomType: 'private', stayLength: 'long',
    prompts: [{ id: 'house_rule', answer: '  Lights   off by 11. ' }, { id: 'pet_peeve', answer: '' }],
  } });
  assert.equal(ok.status, 200);
  const u = ok.data.user;
  assert.equal(u.hometown, 'Almora');
  assert.deepEqual(u.languages, ['Hindi', 'English'], 'unknown languages are dropped');
  assert.deepEqual([u.workStyle, u.roomType, u.stayLength], ['hybrid', 'private', 'long']);
  assert.deepEqual(u.prompts, [{ id: 'house_rule', answer: 'Lights off by 11.' }], 'whitespace tidied, empty answers dropped');

  const bad = async (body) => (await call('/me', { method: 'PUT', token: t, body })).status;
  assert.equal(await bad({ workStyle: 'astronaut' }), 400);
  assert.equal(await bad({ prompts: [{ id: 'made_up', answer: 'x' }] }), 400);
  assert.equal(await bad({ prompts: [{ id: 'house_rule', answer: 'a' }, { id: 'house_rule', answer: 'b' }] }), 400);
  assert.equal(await bad({ prompts: [{ id: 'house_rule', answer: 'x'.repeat(161) }] }), 400);
  assert.equal(await bad({ prompts: ['a', 'b', 'c', 'd'] }), 400);
  assert.equal((await call('/me', { method: 'PUT', token: t, body: { workStyle: '' } })).data.user.workStyle, null, 'empty clears it');
});
