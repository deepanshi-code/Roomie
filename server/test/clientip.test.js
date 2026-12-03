import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';

// The check is only mounted when DEBUG_CLIENT_IP=1, so each case builds its own app.
async function start(env) {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  const { createServer } = await import(`../src/app.js?case=${Math.random()}`);
  const { server } = createServer();
  await new Promise((resolve) => server.listen(0, resolve));
  Object.assign(process.env, saved);
  for (const k of Object.keys(env)) if (!(k in saved)) delete process.env[k];
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

let on;
let off;
before(async () => {
  on = await start({ DEBUG_CLIENT_IP: '1' });
  off = await start({});
});
after(() => Promise.all([on, off].map(({ server }) => new Promise((r) => server.close(r)))));

test('the client IP check is off unless DEBUG_CLIENT_IP=1', async () => {
  assert.equal((await fetch(`${off.base}/api/debug/ip`)).status, 404);
  assert.equal((await fetch(`${on.base}/api/debug/ip`)).status, 200);
});

test('the client IP check lists the IP for each possible TRUST_PROXY value', async () => {
  const res = await fetch(`${on.base}/api/debug/ip`, { headers: { 'X-Forwarded-For': '203.0.113.7, 10.0.0.1, 10.0.0.2' } });
  const data = await res.json();
  assert.equal(data.ifTrustProxyWere[0], data.usedNow, 'no TRUST_PROXY set: the direct peer is used');
  assert.equal(data.ifTrustProxyWere[1], '10.0.0.2');
  assert.equal(data.ifTrustProxyWere[2], '10.0.0.1');
  assert.equal(data.ifTrustProxyWere[3], '203.0.113.7', 'three proxies: the visitor');
  assert.equal(data.trustProxySetting, null);
});
