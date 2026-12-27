import test from 'node:test';
import assert from 'node:assert/strict';
import { ServerResponse, type IncomingMessage } from 'node:http';
import { Session } from '../../src/core/http.ts';

test('Malformed cookies never supply the new session identifier', async () => {
  const req = { headers: { cookie: 'clb_sid=invalid' } } as IncomingMessage;
  const session = await Session.open(req);
  assert.equal(session.isNew, true);
  assert.match(session.id, /^[0-9a-f]{64}$/);
  assert.deepEqual(session.data, {});
});

test('Production logout expires a secure host-only cookie even behind a proxy', async t => {
  const previous = process.env.APP_ENV;
  t.after(() => {
    if (previous === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = previous;
  });
  process.env.APP_ENV = 'production';
  const req = { headers: {}, socket: {} } as IncomingMessage;
  const res = new ServerResponse(req);
  const session = new Session('a'.repeat(64), {});
  await session.destroy();
  await session.save(res, req);
  assert.equal(res.getHeader('Set-Cookie'), 'clb_sid=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax; Secure');
});
