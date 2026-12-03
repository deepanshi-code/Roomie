import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.DB_PATH = ':memory:';
const { createServer } = await import('../src/app.js');
const { buildCsp, inlineScriptHashes } = await import('../src/security.js');

let server;
let base;

before(async () => {
  ({ server } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((resolve) => server.close(resolve)));

test('API responses carry the security headers and no X-Powered-By', async () => {
  for (const path of ['/api/health', '/api/does-not-exist', '/uploads/missing.jpg']) {
    const res = await fetch(base + path);
    const csp = res.headers.get('content-security-policy');
    assert.ok(csp, `${path} has a CSP`);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /object-src 'none'/);
    assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/, 'inline scripts are not allowed wholesale');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(res.headers.get('permissions-policy'), /camera=\(\)/);
    assert.equal(res.headers.get('x-powered-by'), null);
    // HSTS is production-only (localhost runs over plain HTTP).
    assert.equal(res.headers.get('strict-transport-security'), null);
  }
});

test('inline scripts are allowed only by their exact hash', () => {
  const body = "\n  document.documentElement.dataset.theme = 'home';\n";
  const html = `<html><head><script>${body}</script><script type="module" src="/a.js"></script><script></script></head></html>`;
  const hashes = inlineScriptHashes(html);
  const expected = `'sha256-${crypto.createHash('sha256').update(body, 'utf8').digest('base64')}'`;
  assert.deepEqual(hashes, [expected], 'one hash, for the inline script only (not src= or empty ones)');
  assert.match(buildCsp(hashes), new RegExp(`script-src 'self' ${expected.replace(/[+/]/g, '\\$&')}`));
});

test('the hash is the same whether the file has Windows or Unix line endings', () => {
  const lf = '<script>\n  var a = 1;\n  var b = 2;\n</script>';
  assert.deepEqual(inlineScriptHashes(lf.replace(/\n/g, '\r\n')), inlineScriptHashes(lf));
});
