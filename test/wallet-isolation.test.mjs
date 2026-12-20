import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Keypair } from '@stellar/stellar-sdk';

test('merchant and guest panels isolate their payment links', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'kaporalink-test-'));
  const database = join(directory, 'wallets.sqlite');
  process.env.DB_PATH = database;
  const { readDemoOwner, reserveDemoSlot } = await import('../server/demo-session.mjs');
  const { createInvoice, db, setState } = await import('../server/store.mjs');
  const first = Keypair.random();
  const second = Keypair.random();
  const fields = { client: 'Test client', total: 10000000, deposit: 3000000, asset: 'XLM' };
  const receipt = await createInvoice({ ...fields, project: 'First merchant', mode: 'wallet', receiver: first.publicKey(), owner: first.publicKey() });
  await createInvoice({ ...fields, project: 'Second merchant', mode: 'wallet', receiver: second.publicKey(), owner: second.publicKey() });
  await createInvoice({ ...fields, project: 'Operator example', mode: 'demo', receiver: first.publicKey() });
  const demoCookie = `kaporalink_demo=${'a'.repeat(64)}`;
  const guestOwner = readDemoOwner({ get: () => demoCookie });
  const guestInvoice = await createInvoice({ ...fields, project: 'Guest example', mode: 'sandbox-demo', receiver: first.publicKey(), owner: guestOwner });
  assert.deepEqual(await Promise.all(Array.from({ length: 4 }, () => reserveDemoSlot(guestOwner))), [true, true, true, false]);
  await setState('seed', '1');
  db.close();

  const server = spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', DB_PATH: database,
      ADMIN_TOKEN: '', VITE_PUBLIC_SANDBOX_DEMO: 'true', FYSTACK_API_KEY: 'fixture', FYSTACK_API_SECRET: 'fixture',
      FYSTACK_WALLET_ID: 'fixture', FYSTACK_STELLAR_ASSET_ID: 'fixture', FYSTACK_ASSET: 'XLM', COOKIE_SECURE: 'false' },
    stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true,
  });
  const closed = once(server, 'close');
  t.after(async () => {
    server.kill();
    await closed;
    await rm(directory, { recursive: true, force: true });
  });
  const base = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Test server did not start')), 8000);
    server.once('error', reject);
    server.stdout.on('data', chunk => {
      const url = chunk.toString().match(/KaporaLink (http:\/\/127\.0\.0\.1:\d+)/)?.[1];
      if (url) { clearTimeout(timeout); resolve(url); }
    });
  });

  function request(path, { cookie, body } = {}) {
    const headers = {};
    if (cookie) headers.cookie = cookie;
    if (body) headers['Content-Type'] = 'application/json';
    return fetch(`${base}/api${path}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  }
  async function signIn(key) {
    const challenge = await request('/wallet/challenge', { body: { address: key.publicKey() } });
    assert.equal(challenge.status, 200);
    const challengeCookie = challenge.headers.getSetCookie().at(-1).split(';')[0];
    const { message } = await challenge.json();
    const signature = Buffer.from(key.signMessage(message)).toString('base64');
    if (key === first) {
      const otherSignature = Buffer.from(second.signMessage(message)).toString('base64');
      assert.equal((await request('/wallet/verify', { cookie: challengeCookie, body: { signature: otherSignature } })).status, 401);
    }
    const options = { cookie: challengeCookie, body: { signature } };
    const verified = await request('/wallet/verify', options);
    assert.equal(verified.status, 200);
    assert.deepEqual(await verified.json(), { address: key.publicKey() });
    assert.equal((await request('/wallet/verify', options)).status, 401);
    const session = verified.headers.getSetCookie().at(-1);
    assert.match(session, /HttpOnly/i);
    return session.split(';')[0];
  }

  assert.equal((await request('/wallet/invoices')).status, 401);
  const firstSession = await signIn(first);
  const secondSession = await signIn(second);
  assert.deepEqual((await (await request('/wallet/invoices', { cookie: firstSession })).json()).map(row => row.project), ['First merchant']);
  assert.deepEqual((await (await request('/wallet/invoices', { cookie: secondSession })).json()).map(row => row.project), ['Second merchant']);
  assert.deepEqual((await (await request('/invoices')).json()).map(row => row.project), ['Operator example']);
  assert.deepEqual(await (await request('/demo/invoices')).json(), []);
  assert.deepEqual((await (await request('/demo/invoices', { cookie: demoCookie })).json()).map(row => row.project), ['Guest example']);
  assert.equal((await (await request(`/pay/${guestInvoice.id}`, { cookie: demoCookie })).json()).sampleWallet, true);
  assert.equal((await (await request(`/pay/${guestInvoice.id}`)).json()).sampleWallet, undefined);
  assert.equal((await request(`/pay/${guestInvoice.id}/demo`, { body: { stage: 'deposit' } })).status, 400);
  assert.equal((await request('/demo/invoices', { body: { ...fields, project: 'Over the limit', total: '1.01', deposit: '0.30' } })).status, 400);
  const publicInvoice = await (await request(`/pay/${receipt.id}`)).json();
  assert.equal(publicInvoice.project, 'First merchant');
  assert.equal('owner' in publicInvoice, false);
  await request('/wallet/logout', { cookie: firstSession, body: {} });
  assert.equal((await request('/wallet/invoices', { cookie: firstSession })).status, 401);
  assert.equal((await request('/wallet/invoices', { cookie: secondSession })).status, 200);
});
