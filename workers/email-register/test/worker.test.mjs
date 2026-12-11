import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../src/worker.js', import.meta.url), 'utf8');
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

function fixture(entries = [['existing@jeffpowell.dev', 'DEFAULT']]) {
  const values = new Map(entries);
  const writes = [];
  const env = {
    KV_EMAIL: {
      get: async (key) => values.get(key) ?? null,
      put: async (key, value) => { values.set(key, value); writes.push([key, value]); }
    },
    ASSETS: { fetch: async () => new Response('asset') }
  };
  async function request(method, body, prefix = 'existing') {
    const url = new URL('https://example.test/api/alias');
    if (method === 'GET') url.searchParams.set('prefix', prefix);
    return worker.fetch(new Request(url, {
      method,
      ...(method === 'PUT' ? { body: JSON.stringify(body) } : {})
    }), env);
  }
  return { env, values, writes, request };
}

test('lookup normalizes prefixes and full alias addresses', async () => {
  const { request, writes } = fixture();
  for (const prefix of ['existing', ' Existing@JeffPowell.Dev ']) {
    const response = await request('GET', null, prefix);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { email: 'existing@jeffpowell.dev', target: 'DEFAULT' });
  }
  assert.equal(writes.length, 0);
});

test('updates DEFAULT, DROP, and custom destinations', async () => {
  const { request, values } = fixture();
  for (const target of ['DROP', 'DEFAULT', ' Person@example.com ']) {
    const response = await request('PUT', { prefix: 'EXISTING@jeffpowell.dev', target });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).target, target.trim());
    assert.equal(values.get('existing@jeffpowell.dev'), target.trim());
  }
});

test('missing aliases are not created by lookup or update', async () => {
  const { request, writes } = fixture([]);
  assert.equal((await request('GET')).status, 404);
  assert.equal((await request('PUT', { prefix: 'existing', target: 'DROP' })).status, 404);
  assert.equal(writes.length, 0);
});

test('invalid prefixes and targets never write KV', async () => {
  const { request, writes } = fixture();
  for (const prefix of ['', null, 42, 'PRIMARY_STATUS!', 'other@example.com', '<script>']) {
    assert.equal((await request('PUT', { prefix, target: 'DROP' })).status, 400);
  }
  for (const target of ['', null, 42, 'drop', 'not-an-email', 'a@b', 'a@example.com\r\nBcc: b@example.com']) {
    assert.equal((await request('PUT', { prefix: 'existing', target })).status, 400);
  }
  for (const body of [null, [], 'text']) {
    assert.equal((await request('PUT', body)).status, 400);
  }
  assert.equal(writes.length, 0);
});

test('malformed JSON returns 400', async () => {
  const { env } = fixture();
  const response = await worker.fetch(new Request('https://example.test/api/alias', {
    method: 'PUT', body: '{'
  }), env);
  assert.equal(response.status, 400);
});

test('KV failures produce safe errors', async () => {
  const { env } = fixture();
  env.KV_EMAIL.get = async () => { throw new Error('private storage detail'); };
  const response = await worker.fetch(new Request('https://example.test/api/alias?prefix=existing'), env);
  assert.equal(response.status, 500);
  assert.equal((await response.text()).includes('private storage detail'), false);
});

test('registration still creates new aliases and rejects duplicates', async () => {
  const { env, values } = fixture();
  const register = (prefix) => worker.fetch(new Request('https://example.test/api/register', {
    method: 'POST', body: JSON.stringify({ prefix, target: 'DEFAULT' })
  }), env);
  assert.equal((await register('new')).status, 200);
  assert.equal(values.get('new@jeffpowell.dev'), 'DEFAULT');
  assert.equal((await register('existing')).status, 409);
});

test('static assets are still served', async () => {
  const { env } = fixture();
  const response = await worker.fetch(new Request('https://example.test/'), env);
  assert.equal(await response.text(), 'asset');
});
