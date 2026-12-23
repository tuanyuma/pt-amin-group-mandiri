/**
 * gas-client.js — Klien REST API CORS-safe untuk Google Apps Script (Combo 1 Hybrid Stack)
 * PT. Amin Group Mandiri (PT AGM).
 *
 * Aturan Hybrid GAS:
 * - POST memakai Content-Type: text/plain;charset=utf-8 + redirect: 'follow' (bebas preflight CORS).
 * - Token sesi HMAC dikirim di body JSON (_token) dan disimpan di sessionStorage.
 * - SWR cache di localStorage mempercepat render publik (< 100ms).
 */
(function (root) {
  'use strict';

  function createMemoryStorage() {
    var map = Object.create(null);
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
      setItem: function (k, v) { map[k] = String(v); },
      removeItem: function (k) { delete map[k]; }
    };
  }

  function safeStorage(kind) {
    try {
      var st = root[kind];
      if (!st) return createMemoryStorage();
      var testKey = '__agm_t__';
      st.setItem(testKey, '1');
      st.removeItem(testKey);
      return st;
    } catch (e) {
      return createMemoryStorage();
    }
  }

  function newRequestId(prefix) {
    var p = prefix || 'REQ';
    if (root.crypto && typeof root.crypto.randomUUID === 'function') {
      return p + '-' + root.crypto.randomUUID().slice(0, 12).toUpperCase();
    }
    return p + '-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  function createSessionStore(storageOverride) {
    var store = storageOverride || safeStorage('sessionStorage');
    var KEY = 'agm_admin_session_v1';
    return {
      get: function () {
        try {
          var raw = store.getItem(KEY);
          if (!raw) return null;
          var parsed = JSON.parse(raw);
          if (!parsed || !parsed.token) return null;
          if (parsed.expiresAt && Date.now() >= Date.parse(parsed.expiresAt)) {
            store.removeItem(KEY);
            return null;
          }
          return parsed;
        } catch (e) {
          return null;
        }
      },
      set: function (sessionObj) {
        try {
          store.setItem(KEY, JSON.stringify(sessionObj));
        } catch (e) {}
      },
      clear: function () {
        try { store.removeItem(KEY); } catch (e) {}
      }
    };
  }

  function createGasClient(baseUrl, options) {
    var opts = options || {};
    var fetchFn = opts.fetchImpl || (typeof fetch === 'function' ? fetch.bind(root) : null);
    var localStore = opts.localStore || safeStorage('localStorage');
    var timeoutMs = Number(opts.timeoutMs || 15000);
    var maxRetries = Number(opts.maxRetries !== undefined ? opts.maxRetries : 2);
    var cachePrefix = opts.cachePrefix || 'agm_swr_';
    var retryBaseMs = Number(opts.retryBaseMs !== undefined ? opts.retryBaseMs : 400);

    function isConfigured() {
      if (typeof baseUrl !== 'string') return false;
      var trimmed = baseUrl.trim();
      return /^https:\/\//i.test(trimmed) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed);
    }

    function readLocal(key) {
      try {
        var raw = localStore.getItem(cachePrefix + key);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    }

    function writeLocal(key, data) {
      try {
        localStore.setItem(cachePrefix + key, JSON.stringify({ at: Date.now(), data: data }));
      } catch (e) {}
    }

    async function fetchWithTimeout(url, init) {
      if (!fetchFn) throw new Error('Fetch API tidak tersedia di lingkungan ini.');
      var controller = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;
      try {
        var merged = Object.assign({}, init, { redirect: 'follow' });
        if (controller) merged.signal = controller.signal;
        return await fetchFn(url, merged);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    async function requestWithRetry(url, init, retriesAllowed) {
      if (!isConfigured()) {
        return {
          ok: false,
          data: null,
          error: { code: 'NOT_CONFIGURED', message: 'URL API server belum diisi di assets/config.js.' },
          meta: {}
        };
      }
      var lastErr = null;
      for (var attempt = 0; attempt <= retriesAllowed; attempt++) {
        try {
          var res = await fetchWithTimeout(url, init);
          var text = await res.text();
          try {
            return JSON.parse(text);
          } catch (parseErr) {
            return {
              ok: false,
              data: null,
              error: {
                code: 'INVALID_RESPONSE',
                message: 'Server tidak mengembalikan format JSON yang valid. Pastikan deployment Apps Script berakses Anyone.'
              },
              meta: { status: res.status }
            };
          }
        } catch (err) {
          lastErr = err;
          if (attempt >= retriesAllowed) break;
          await new Promise(function (r) { setTimeout(r, retryBaseMs * Math.pow(2, attempt)); });
        }
      }
      var isAbort = lastErr && lastErr.name === 'AbortError';
      return {
        ok: false,
        data: null,
        error: {
          code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isAbort
            ? 'Koneksi ke server terlalu lama. Periksa jaringan Anda lalu tekan Coba Lagi.'
            : 'Gagal terhubung ke server PT AGM. Periksa koneksi internet Anda, lalu coba lagi.'
        },
        meta: {}
      };
    }

    return {
      isConfigured: isConfigured,
      get: async function (action, params, callOpts) {
        var co = callOpts || {};
        if (co.swrKey && typeof co.onStale === 'function') {
          var hit = readLocal(co.swrKey);
          if (hit && hit.data) co.onStale(hit.data, hit.at);
        }
        if (!isConfigured()) {
          return {
            ok: false,
            data: null,
            error: { code: 'NOT_CONFIGURED', message: 'URL API server belum diisi di assets/config.js.' },
            meta: {}
          };
        }
        var url = new URL(baseUrl);
        url.searchParams.set('action', action);
        var p = params || {};
        Object.keys(p).forEach(function (k) {
          if (p[k] !== undefined && p[k] !== null && p[k] !== '') {
            url.searchParams.set(k, String(p[k]));
          }
        });
        var res = await requestWithRetry(url.toString(), { method: 'GET' }, maxRetries);
        if (res && res.ok && co.swrKey) writeLocal(co.swrKey, res.data);
        return res;
      },
      post: async function (action, payload, callOpts) {
        var co = callOpts || {};
        var body = { action: action, payload: payload || {} };
        if (co.token) body._token = co.token;
        // Retry POST hanya bila caller menandai idempoten (memiliki reqId) atau read-only admin.dashboard
        var retries = co.idempotent ? maxRetries : 0;
        return requestWithRetry(baseUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(body)
        }, retries);
      },
      clearCache: function (swrKey) {
        try { localStore.removeItem(cachePrefix + swrKey); } catch (e) {}
      }
    };
  }

  var api = {
    createGasClient: createGasClient,
    createSessionStore: createSessionStore,
    newRequestId: newRequestId
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.AgmGasClient = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
