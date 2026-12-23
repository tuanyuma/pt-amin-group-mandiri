import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import path from 'node:path';

const ROOT = path.resolve('d:/01. CUSTOM WEBAPP/01. COMPANY PROFILE PT. AMIN GROUP MANDIRI + BUSINNES');

function createFakeSheet(name) {
  const rows = [];
  return {
    getLastRow: () => rows.length,
    getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
    setFrozenRows: () => {},
    getRange(row, col, numRows, numCols) {
      return {
        getValues() {
          const out = [];
          for (let r = 0; r < numRows; r++) {
            const src = rows[row - 1 + r] || [];
            const line = [];
            for (let c = 0; c < numCols; c++) line.push(src[col - 1 + c] !== undefined ? src[col - 1 + c] : '');
            out.push(line);
          }
          return out;
        },
        setValues(matrix) {
          for (let r = 0; r < matrix.length; r++) {
            const idx = row - 1 + r;
            if (!rows[idx]) rows[idx] = [];
            for (let c = 0; c < matrix[r].length; c++) rows[idx][col - 1 + c] = matrix[r][c];
          }
        },
        setFontWeight() {}
      };
    },
    _rows: rows
  };
}

function createAuthSandbox(fetchResponder) {
  const sheets = new Map();
  const propsStore = {
    SPREADSHEET_ID: 'fake-ss',
    SESSION_SECRET: 'super-secret-session-key-32-chars-minimum',
    QR_HMAC_SECRET: 'super-secret-qr-hmac-key-32-chars-minimum',
    GOOGLE_CLIENT_ID: '123456-agm.apps.googleusercontent.com',
    ADMIN_EMAILS: 'admin@amingroupmandiri.co.id, owner@amingroupmandiri.co.id'
  };
  const cacheStore = new Map();

  const fakeSS = {
    getSheetByName: name => sheets.get(name) || null,
    insertSheet(name) { const s = createFakeSheet(name); sheets.set(name, s); return s; }
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, isFinite, parseInt, encodeURIComponent,
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => ({ ...propsStore }),
        getProperty: k => (k in propsStore ? propsStore[k] : null),
        setProperty: (k, v) => { propsStore[k] = String(v); },
        deleteProperty: k => { delete propsStore[k]; },
        setProperties: obj => Object.entries(obj).forEach(([k, v]) => { propsStore[k] = String(v); })
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => (cacheStore.has(k) ? cacheStore.get(k) : null),
        put: (k, v) => cacheStore.set(k, String(v)),
        remove: k => cacheStore.delete(k)
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    SpreadsheetApp: { openById: () => fakeSS, getActiveSpreadsheet: () => fakeSS },
    UrlFetchApp: {
      fetch: url => fetchResponder(url)
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      newBlob: (data) => ({
        getBytes: () => Buffer.from(typeof data === 'string' ? data : Buffer.from(data)),
        getDataAsString: () => Buffer.from(data).toString('utf8')
      }),
      base64Decode: str => Buffer.from(str, 'base64'),
      base64EncodeWebSafe: buf => Buffer.from(buf).toString('base64url'),
      computeDigest: (_alg, str) => crypto.createHash('sha256').update(String(str), 'utf8').digest(),
      computeHmacSha256Signature: (msg, key) => crypto.createHmac('sha256', String(key)).update(String(msg), 'utf8').digest()
    },
    _props: propsStore,
    _cache: cacheStore
  };

  vm.createContext(sandbox);
  for (const file of ['Config.gs', 'SheetsRepo.gs', 'Setup.gs', 'AuditService.gs', 'AuthService.gs']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'backend', file), 'utf8'), sandbox, { filename: file });
  }
  sandbox.setupDatabaseSheets();
  return sandbox;
}

test('Google Login berhasil untuk email di allowlist dan menerbitkan token HMAC valid', () => {
  const gs = createAuthSandbox(() => ({
    getResponseCode: () => 200,
    getContentText: () => JSON.stringify({
      aud: '123456-agm.apps.googleusercontent.com',
      iss: 'https://accounts.google.com',
      email: 'admin@amingroupmandiri.co.id',
      email_verified: 'true',
      name: 'Direktur PT AGM',
      exp: String(Math.floor(Date.now() / 1000) + 3600)
    })
  }));

  const res = gs.loginWithGoogle_('aaa.bbb.ccc');
  assert.ok(res.token.includes('.'));
  assert.equal(res.actor.method, 'google');
  assert.equal(res.actor.sub, 'admin@amingroupmandiri.co.id');

  const verified = gs.requireAdmin_(res.token);
  assert.equal(verified.role, 'admin');
  assert.equal(verified.sub, 'admin@amingroupmandiri.co.id');
});

test('Google Login menolak email di luar allowlist dan aud salah', () => {
  const gsDeny = createAuthSandbox(() => ({
    getResponseCode: () => 200,
    getContentText: () => JSON.stringify({
      aud: '123456-agm.apps.googleusercontent.com',
      iss: 'https://accounts.google.com',
      email: 'stranger@gmail.com',
      email_verified: 'true'
    })
  }));
  assert.throws(() => gsDeny.loginWithGoogle_('aaa.bbb.ccc'), err => err.appCode === 'FORBIDDEN');

  const gsWrongAud = createAuthSandbox(() => ({
    getResponseCode: () => 200,
    getContentText: () => JSON.stringify({
      aud: 'other-app.apps.googleusercontent.com',
      email: 'admin@amingroupmandiri.co.id',
      email_verified: 'true'
    })
  }));
  assert.throws(() => gsWrongAud.loginWithGoogle_('aaa.bbb.ccc'), err => err.appCode === 'UNAUTHORIZED');
});

test('Login Darurat: sukses dengan kredensial valid, error generik saat salah, lockout setelah 5x gagal', () => {
  const gs = createAuthSandbox();
  gs.setEmergencyCredentials('admin.agm', 'SandiDarurat#2026');

  const ok = gs.loginWithEmergency_('admin.agm', 'SandiDarurat#2026');
  assert.equal(ok.actor.method, 'emergency');
  assert.equal(gs.requireAdmin_(ok.token).sub, 'admin.agm');

  // 5x gagal (campur user salah & password salah) -> error generik sama
  const msgs = new Set();
  for (let i = 0; i < 5; i++) {
    assert.throws(
      () => gs.loginWithEmergency_(i === 0 ? 'bukan.admin' : 'admin.agm', 'SalahPass123'),
      err => { msgs.add(err.message); return err.appCode === 'UNAUTHORIZED'; }
    );
  }
  assert.equal(msgs.size, 1);

  // Percobaan ke-6 langsung LOCKED meskipun sandi benar DAN meski CacheService terhapus (evicted)
  gs._cache.clear();
  assert.throws(
    () => gs.loginWithEmergency_('admin.agm', 'SandiDarurat#2026'),
    err => err.appCode === 'LOCKED'
  );
});

test('Google Login menolak token dengan iss bukan Google', () => {
  const gsBadIss = createAuthSandbox(() => ({
    getResponseCode: () => 200,
    getContentText: () => JSON.stringify({
      aud: '123456-agm.apps.googleusercontent.com',
      iss: 'https://evil.example.com',
      email: 'admin@amingroupmandiri.co.id',
      email_verified: 'true'
    })
  }));
  assert.throws(() => gsBadIss.loginWithGoogle_('aaa.bbb.ccc'), err => err.appCode === 'UNAUTHORIZED');
});

test('requireAdmin_ menolak token dimodifikasi, setelah logout, dan saat email dicabut dari allowlist', () => {
  const gs = createAuthSandbox(() => ({
    getResponseCode: () => 200,
    getContentText: () => JSON.stringify({
      aud: '123456-agm.apps.googleusercontent.com',
      iss: 'https://accounts.google.com',
      email: 'admin@amingroupmandiri.co.id',
      email_verified: 'true'
    })
  }));
  const res = gs.loginWithGoogle_('aaa.bbb.ccc');

  // Token dimodifikasi
  assert.throws(() => gs.requireAdmin_(res.token + 'x'), err => err.appCode === 'UNAUTHORIZED');

  // Logout mencabut token via blocklist jti
  gs.logoutAdmin_(res.token);
  assert.throws(() => gs.requireAdmin_(res.token), err => err.appCode === 'UNAUTHORIZED');

  // Token baru dicabut bila email dihapus dari ADMIN_EMAILS
  const res2 = gs.loginWithGoogle_('aaa.bbb.ccc');
  gs._props.ADMIN_EMAILS = 'owner@amingroupmandiri.co.id';
  gs.resetPropMemo_();
  assert.throws(() => gs.requireAdmin_(res2.token), err => err.appCode === 'FORBIDDEN');
});

test('AuditService menyensor JWT dan secret sebelum tersimpan', () => {
  const gs = createAuthSandbox();
  const clean = gs.redactSensitive_('Login gagal token=abc12345 dan eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmno');
  assert.ok(!clean.includes('abc12345'));
  assert.ok(!clean.includes('eyJhbGci'));
  assert.ok(clean.includes('[REDACTED]'));
  assert.ok(clean.includes('[REDACTED_JWT]'));
});
