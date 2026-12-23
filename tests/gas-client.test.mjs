import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createGasClient, createSessionStore, newRequestId } = require('../frontend/assets/gas-client.js');

function makeMemStore() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
}

test('POST memakai Content-Type text/plain, redirect follow, dan mengirim _token di JSON body', async () => {
  let capturedUrl = '';
  let capturedInit = null;
  const client = createGasClient('https://script.google.com/macros/s/AKfycbTest/exec', {
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return { status: 200, text: async () => JSON.stringify({ ok: true, data: { saved: true }, error: null, meta: {} }) };
    }
  });

  const res = await client.post('admin.cms.save', { whatsapp: '62812000' }, { token: 'tok.sig' });
  assert.equal(res.ok, true);
  assert.equal(capturedUrl, 'https://script.google.com/macros/s/AKfycbTest/exec');
  assert.equal(capturedInit.method, 'POST');
  assert.equal(capturedInit.redirect, 'follow');
  assert.equal(capturedInit.headers['Content-Type'], 'text/plain;charset=utf-8');
  const parsedBody = JSON.parse(capturedInit.body);
  assert.equal(parsedBody.action, 'admin.cms.save');
  assert.equal(parsedBody._token, 'tok.sig');
  assert.equal(parsedBody.payload.whatsapp, '62812000');
});

test('GET mendukung SWR cache (onStale instan) dan memperbarui cache dari server', async () => {
  const store = makeMemStore();
  store.setItem('agm_swr_bootstrap', JSON.stringify({ at: 1000, data: { version: 'v1' } }));
  let staleReceived = null;

  const client = createGasClient('https://script.google.com/macros/s/AKfycbTest/exec', {
    localStore: store,
    fetchImpl: async (url) => {
      assert.ok(url.includes('action=public.bootstrap'));
      return { status: 200, text: async () => JSON.stringify({ ok: true, data: { version: 'v2' }, error: null, meta: {} }) };
    }
  });

  const res = await client.get('public.bootstrap', {}, {
    swrKey: 'bootstrap',
    onStale: d => { staleReceived = d; }
  });
  assert.deepEqual(staleReceived, { version: 'v1' });
  assert.equal(res.ok, true);
  assert.equal(res.data.version, 'v2');
  assert.equal(JSON.parse(store.getItem('agm_swr_bootstrap')).data.version, 'v2');
});

test('GET retry saat jaringan gagal sementara dan menangani respons non-JSON dengan ramah', async () => {
  let attempts = 0;
  const client = createGasClient('https://script.google.com/macros/s/AKfycbTest/exec', {
    maxRetries: 2,
    retryBaseMs: 1,
    fetchImpl: async () => {
      attempts++;
      if (attempts < 2) throw new Error('network down');
      return { status: 200, text: async () => JSON.stringify({ ok: true, data: { status: 'ok' }, error: null, meta: {} }) };
    }
  });
  const ok = await client.get('health');
  assert.equal(ok.ok, true);
  assert.equal(attempts, 2);

  const htmlClient = createGasClient('https://script.google.com/macros/s/AKfycbTest/exec', {
    maxRetries: 0,
    fetchImpl: async () => ({ status: 200, text: async () => '<html>Login Google</html>' })
  });
  const bad = await htmlClient.get('health');
  assert.equal(bad.ok, false);
  assert.equal(bad.error.code, 'INVALID_RESPONSE');
});

test('createSessionStore menolak sesi kadaluarsa dan newRequestId unik', () => {
  const store = createSessionStore(makeMemStore());
  store.set({ token: 'abc.def', expiresAt: new Date(Date.now() + 60000).toISOString() });
  assert.equal(store.get().token, 'abc.def');

  store.set({ token: 'old.tok', expiresAt: new Date(Date.now() - 1000).toISOString() });
  assert.equal(store.get(), null);

  assert.notEqual(newRequestId('RFQ'), newRequestId('RFQ'));
});

test('gas-client menolak URL http non-localhost dan menerima https/localhost', () => {
  const bad = createGasClient('http://insecure.example.com/exec');
  assert.equal(bad.isConfigured(), false);
  const local = createGasClient('http://localhost:8787/exec');
  assert.equal(local.isConfigured(), true);
  const prod = createGasClient('https://script.google.com/macros/s/AKfycb/exec');
  assert.equal(prod.isConfigured(), true);
});
