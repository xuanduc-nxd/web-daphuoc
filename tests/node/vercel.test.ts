import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { handle as handler } from '../../src/app.ts';
import { execFileSync } from 'node:child_process';
import { responseHeaders } from '../../src/core/headers.ts';
import { ServerResponse, type IncomingMessage } from 'node:http';

test('HSTS applies only to HTTPS in production and does not bind other subdomains', t => {
  const old = process.env.APP_ENV;
  t.after(()=>{ if (old===undefined) delete process.env.APP_ENV; else process.env.APP_ENV=old; });
  process.env.APP_ENV='production';
  const req={socket:{encrypted:true},headers:{}} as unknown as IncomingMessage;
  const res=new ServerResponse(req);
  responseHeaders(req,res);
  assert.equal(res.getHeader('Strict-Transport-Security'),'max-age=15552000');
});

test('Vercel bundle loads without require(ESM)', () => {
  execFileSync(process.execPath, ['--no-experimental-require-module', '--input-type=module', '-e',
    "import handler from './api/index.mjs'; if (typeof handler !== 'function') process.exit(1)"]);
});

test('HTTP handler handles legacy routes without starting a listener on import', async t => {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  const request = (path: string, method = 'GET') =>
    fetch('http://127.0.0.1:' + address.port + path, { method, redirect: 'manual' });
  const login = await request('/login');
  const health = await request('/healthz');
  assert.deepEqual(await health.json(),{ok:true});
  assert.equal(health.headers.get('cache-control'),'no-store');
  assert.match(health.headers.get('x-request-id') || '',/^[a-f0-9-]{36}$/);
  assert.notEqual(health.headers.get('x-request-id'),login.headers.get('x-request-id'));
  assert.equal((await request('/healthz','POST')).status,405);
  assert.equal(await (await request('/healthz','HEAD')).text(),'');
  assert.equal(login.headers.get('x-frame-options'),'DENY');
  assert.equal(login.headers.get('x-content-type-options'),'nosniff');
  assert.match(login.headers.get('permissions-policy') || '',/camera=\(\)/);
  assert.equal(login.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
  assert.equal(login.headers.has('strict-transport-security'),false);
  assert.match(login.headers.get('content-security-policy') || '',/frame-ancestors 'none'/);
  const policy = login.headers.get('content-security-policy-report-only') || '';
  for (const source of ['blob:', 'https://api.cloudinary.com', 'https://www.youtube-nocookie.com']) assert(policy.includes(source));
  assert.equal((await request('/csp-report','POST')).status,204);
  assert.equal(login.headers.get('cache-control'),'no-store');
  for (const [url,seconds] of [['/JS/site.js?v=test',2592000],['/assets/images/logo.webp?v=test',31536000],['/JS/site.js',3600]] as const) {
    const response = await request(url,'HEAD');
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control') || '',new RegExp('max-age='+seconds));
  }
  for (const url of ['/missing.css?v=test','/admin/posts.php','/Blog.php/invalid']) {
    assert.equal((await request(url)).headers.get('cache-control'),'no-store');
  }
  assert.equal((await request('/JS/site.js?v=test','POST')).headers.get('cache-control'),'no-store');
  assert.equal(login.status, 302);
  assert.equal(login.headers.get('location'), '/admin/login.php');
  assert.equal((await request('/admin/post-edit.php?id=example')).status, 302);
  assert.equal((await request('/Activities.php', 'POST')).status, 405);
  assert.equal((await request('/unknown.php')).status, 404);
  assert.equal((await request('/.env')).status, 404);
  assert.equal((await request('/my-task/task1/yeucau1.md')).status, 404);
});
