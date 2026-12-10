// Unit tests for even-toolkit/pass (built output). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createPassClient, memoryPassStorage, PassError, hasCheckoutReturn } from '../dist/pass/index.js';

const BASE = 'https://pass.example.test';
const TOKEN = 'T'.repeat(43);
const SESSION = 'cs_test_a1b2c3d4e5f6';

/** Fake server: routes -> (body, headers) => [status, json]. Records calls. */
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, init, body, headers: init.headers ?? {} });
    const path = new URL(url).pathname;
    const route = routes[`${init.method} ${path}`];
    if (!route) return new Response('{"error":"not_found"}', { status: 404 });
    const [status, json] = await route(body, init.headers ?? {});
    return new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } });
  };
  fn.calls = calls;
  return fn;
}

function setup(routes = {}, over = {}) {
  const fetch = fakeFetch(routes);
  const storage = memoryPassStorage();
  const client = createPassClient({ baseUrl: BASE, proxyKey: 'pk', app: 'market', returnTo: 'https://even-market.vercel.app/pass', storage, fetch, deviceName: 'iPhone', ...over });
  return { client, fetch, storage };
}

const STATUS = { active: true, plan: 'monthly', status: 'active', current_period_end: 1900000000, credits: 0, disputed: false, usage: { used: 3, limit: 10 }, devices: { count: 1, max: 5, full: false } };

test('without baseUrl the client is disabled and never calls fetch', async () => {
  const { client, fetch } = setup({}, { baseUrl: undefined });
  assert.equal(client.enabled, false);
  await assert.rejects(client.startCheckout('monthly'), (e) => e instanceof PassError && e.code === 'disabled');
  await assert.rejects(client.linkStart('a@b.co'), { code: 'disabled' });
  assert.equal(await client.status(), null);
  assert.equal(fetch.calls.length, 0);
});

test('only https (or localhost) base URLs are accepted', () => {
  assert.throws(() => createPassClient({ baseUrl: 'http://evil.example', app: 'x', storage: memoryPassStorage() }), { code: 'invalid_input' });
  createPassClient({ baseUrl: 'http://localhost:8787', app: 'x', storage: memoryPassStorage() });
});

test('checkout sends a S256 challenge of a stored verifier, never the verifier', async () => {
  const { client, fetch, storage } = setup({ 'POST /pass/checkout': () => [200, { url: 'https://checkout.stripe.com/c/pay/x' }] });
  const url = await client.startCheckout('monthly');
  assert.equal(url, 'https://checkout.stripe.com/c/pay/x');
  const verifier = storage.data.get('even-pass:verifier');
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
  const { body, headers, init } = fetch.calls[0];
  assert.equal(body.claim_challenge, createHash('sha256').update(verifier).digest('base64url'));
  assert.deepEqual([body.plan, body.app, body.return_to], ['monthly', 'market', 'https://even-market.vercel.app/pass']);
  assert.ok(!JSON.stringify(body).includes(verifier));
  assert.equal(headers['X-Proxy-Key'], 'pk');
  assert.equal(headers.Authorization, undefined);
  assert.equal(init.redirect, 'error');
  assert.equal(init.credentials, 'omit');
  assert.equal(init.cache, 'no-store');
});

test('a non-https checkout URL from the server is refused', async () => {
  const { client } = setup({ 'POST /pass/checkout': () => [200, { url: 'javascript:alert(1)' }] });
  await assert.rejects(client.startCheckout('credits'), { code: 'unavailable' });
});

test('returning from Checkout claims with the verifier, stores the token, forgets the verifier', async () => {
  const { client, fetch, storage } = setup({
    'POST /pass/checkout': () => [200, { url: 'https://checkout.stripe.com/x' }],
    'POST /pass/claim': (b) => [200, { token: TOKEN, active: true, plan: 'monthly' }],
  });
  await client.startCheckout('monthly');
  const verifier = storage.data.get('even-pass:verifier');
  assert.equal(hasCheckoutReturn(`https://app/x?pass_session=${SESSION}`), true);
  assert.equal(hasCheckoutReturn('https://app/x?a=1'), false);
  assert.equal(await client.completeCheckout(`https://app/pass?tab=1&pass_session=${SESSION}`), 'claimed');
  const claim = fetch.calls[1];
  assert.deepEqual(claim.body, { checkout_session_id: SESSION, claim_verifier: verifier, device_name: 'iPhone' });
  assert.equal(storage.data.get('even-pass:token'), TOKEN);
  assert.equal(storage.data.has('even-pass:verifier'), false);
  assert.equal(await client.hasToken(), true);
  assert.equal(await client.completeCheckout('https://app/pass?pass_cancel=1'), 'canceled');
  assert.equal(await client.completeCheckout('https://app/pass'), 'none');
});

test('claim refuses malformed ids or a missing verifier without calling the server', async () => {
  const { client, fetch } = setup({});
  await assert.rejects(client.claim('cs_test_../../x'), { code: 'claim_failed' });
  await assert.rejects(client.claim(SESSION), { code: 'claim_failed' }, 'no verifier stored');
  assert.equal(fetch.calls.length, 0);
});

test('the token goes only in the Authorization header, never in a URL or body', async () => {
  const { client, fetch, storage } = setup({
    'GET /pass/status': (_b, h) => [h.Authorization === `Bearer ${TOKEN}` ? 200 : 401, STATUS],
    'POST /pass/portal': () => [200, { url: 'https://billing.stripe.com/p/x' }],
    'POST /pass/logout': () => [200, { ok: true }],
  });
  storage.data.set('even-pass:token', TOKEN);
  assert.deepEqual(await client.status(), STATUS);
  assert.equal(await client.portal(), 'https://billing.stripe.com/p/x');
  await client.logout();
  for (const c of fetch.calls) {
    assert.ok(!c.url.includes(TOKEN));
    assert.ok(!JSON.stringify(c.body ?? {}).includes(TOKEN));
  }
  assert.equal(storage.data.has('even-pass:token'), false);
});

test('status: null without a token (no call); a 401 forgets the token', async () => {
  const { client, fetch, storage } = setup({ 'GET /pass/status': () => [401, { error: 'unauthorized' }] });
  assert.equal(await client.status(), null);
  assert.equal(fetch.calls.length, 0);
  storage.data.set('even-pass:token', TOKEN);
  assert.equal(await client.status(), null);
  assert.equal(storage.data.has('even-pass:token'), false);
});

test('server errors map to fixed codes', async () => {
  const cases = [
    [409, 'device_limit', (c) => c.linkVerify('a@b.co', '123456')],
    [401, 'invalid_code', (c) => c.linkVerify('a@b.co', '123456')],
    [429, 'rate_limited', (c) => c.linkStart('a@b.co')],
    [503, 'unavailable', (c) => c.linkStart('a@b.co')],
    [400, 'claim_failed', async (c, s) => { await s.set('even-pass:verifier', 'v'.repeat(43)); return c.claim(SESSION); }],
  ];
  for (const [status, code, fn] of cases) {
    const error = status === 401 ? 'invalid_code' : status === 400 ? 'claim_failed' : 'x';
    const all = () => [status, { error }];
    const { client, storage } = setup({ 'POST /pass/link/verify': all, 'POST /pass/link/start': all, 'POST /pass/claim': all });
    await assert.rejects(fn(client, storage), { code }, `${status}`);
  }
  const net = createPassClient({ baseUrl: BASE, app: 'x', storage: memoryPassStorage(), fetch: async () => { throw new TypeError('offline'); } });
  await assert.rejects(net.linkStart('a@b.co'), { code: 'network' });
});

test('input checks happen before any call', async () => {
  const { client, fetch } = setup({});
  await assert.rejects(client.linkStart('not-an-email'), { code: 'invalid_input' });
  await assert.rejects(client.linkVerify('a@b.co', '12345'), { code: 'invalid_code' });
  await assert.rejects(client.linkVerify('a@b.co', 'abcdef'), { code: 'invalid_code' });
  assert.equal(fetch.calls.length, 0);
});

test('link verify stores the token; a bad token shape from the server is refused', async () => {
  const ok = setup({ 'POST /pass/link/verify': (b) => [200, { token: TOKEN }] });
  await ok.client.linkVerify(' a@b.co ', '12 34 56');
  assert.deepEqual(ok.fetch.calls[0].body, { email: 'a@b.co', code: '123456', device_name: 'iPhone' });
  assert.equal(ok.storage.data.get('even-pass:token'), TOKEN);
  const bad = setup({ 'POST /pass/link/verify': () => [200, { token: 'short' }] });
  await assert.rejects(bad.client.linkVerify('a@b.co', '123456'), { code: 'unavailable' });
  assert.equal(bad.storage.data.has('even-pass:token'), false);
});

test('logout forgets the token even when the server cannot be reached', async () => {
  const storage = memoryPassStorage({ 'even-pass:token': TOKEN });
  const client = createPassClient({ baseUrl: BASE, app: 'x', storage, fetch: async () => { throw new TypeError('offline'); } });
  await client.logout();
  assert.equal(storage.data.has('even-pass:token'), false);
});
