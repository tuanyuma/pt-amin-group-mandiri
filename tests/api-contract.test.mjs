import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import path from 'node:path';

const ROOT = path.resolve('d:/01. CUSTOM WEBAPP/01. COMPANY PROFILE PT. AMIN GROUP MANDIRI + BUSINNES');

function createFakeSheet() {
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

function createApiSandbox() {
  const sheets = new Map();
  const propsStore = {
    SPREADSHEET_ID: 'fake-ss',
    SESSION_SECRET: 'test-session-secret-key-at-least-32-chars',
    QR_HMAC_SECRET: 'test-qr-hmac-secret-key-at-least-32-chars',
    GOOGLE_CLIENT_ID: '123456-agm.apps.googleusercontent.com',
    ADMIN_EMAILS: 'admin@amingroupmandiri.co.id',
    NOTIFY_EMAIL: 'admin@amingroupmandiri.co.id'
  };
  const cacheStore = new Map();
  const sentEmails = [];

  const fakeSS = {
    getSheetByName: name => sheets.get(name) || null,
    insertSheet(name) { const s = createFakeSheet(); sheets.set(name, s); return s; }
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, isFinite, parseInt, encodeURIComponent,
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => ({ ...propsStore }),
        getProperty: k => (k in propsStore ? propsStore[k] : null),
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
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: text => ({
        _text: text,
        setMimeType() { return this; },
        getContent() { return this._text; }
      })
    },
    MailApp: {
      getRemainingDailyQuota: () => 95,
      sendEmail: opts => sentEmails.push(opts)
    },
    UrlFetchApp: {
      fetch: () => ({
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({
          aud: '123456-agm.apps.googleusercontent.com',
          iss: 'https://accounts.google.com',
          email: 'admin@amingroupmandiri.co.id',
          email_verified: 'true',
          name: 'Admin PT AGM'
        })
      })
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      newBlob: data => ({
        getBytes: () => Buffer.from(typeof data === 'string' ? data : Buffer.from(data)),
        getDataAsString: () => Buffer.from(data).toString('utf8')
      }),
      base64Decode: str => Buffer.from(str, 'base64'),
      base64EncodeWebSafe: buf => Buffer.from(buf).toString('base64url'),
      computeDigest: (_alg, str) => crypto.createHash('sha256').update(String(str), 'utf8').digest(),
      computeHmacSha256Signature: (msg, key) => crypto.createHmac('sha256', String(key)).update(String(msg), 'utf8').digest()
    },
    _sentEmails: sentEmails
  };

  vm.createContext(sandbox);
  for (const file of [
    'Config.gs', 'SheetsRepo.gs', 'Setup.gs', 'AuditService.gs',
    'AuthService.gs', 'NotificationService.gs', 'PublicService.gs',
    'AdminService.gs', 'Code.gs'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'backend', file), 'utf8'), sandbox, { filename: file });
  }
  sandbox.setupDatabaseSheets();

  const callGet = params => JSON.parse(sandbox.doGet({ parameter: params }).getContent());
  const callPost = body => JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
  return { gs: sandbox, callGet, callPost };
}

test('GET health & public.bootstrap mengembalikan data publik PT AGM tanpa bocor data sensitif', () => {
  const { callGet } = createApiSandbox();
  const h = callGet({ action: 'health' });
  assert.equal(h.ok, true);
  assert.equal(h.data.status, 'ok');

  const boot = callGet({ action: 'public.bootstrap' });
  assert.equal(boot.ok, true);
  assert.equal(boot.data.katalog.length, 12);
  assert.equal(boot.data.portofolio.length, 5);
  assert.ok(boot.data.pengaturan.profilLengkap.includes('PT Amin Group Mandiri'));
  assert.equal(boot.data.permintaan, undefined);
  assert.equal(boot.data.transaksi, undefined);
});

test('POST public.rfq.create idempoten (reqId), mengirim email, dan menolak honeypot', () => {
  const { gs, callPost } = createApiSandbox();
  const payload = {
    reqId: 'req-unique-001',
    namaPemohon: 'Andi Pratama',
    instansi: 'Dinas Koperasi',
    jenisKlien: 'Instansi Pemerintah',
    telepon: '081234567890',
    email: 'andi@dinas.go.id',
    sektor: 'kopi',
    itemTerkait: 'Kopi Arabika Green Bean 100 kg',
    detailKebutuhan: 'Pengiriman bulan depan dengan surat penawaran resmi.'
  };

  const r1 = callPost({ action: 'public.rfq.create', payload });
  assert.equal(r1.ok, true);
  assert.match(r1.data.kodeTiket, /^RFQ-\d{4}-0001$/);
  assert.equal(r1.data.duplicate, false);
  assert.equal(r1.data.emailNotified, true);
  assert.ok(r1.data.waUrl.startsWith('https://wa.me/6281200000000'));
  assert.equal(gs._sentEmails.length, 1);

  // Replay dengan reqId sama tidak menduplikasi tiket dan tidak mengirim email ganda
  const r2 = callPost({ action: 'public.rfq.create', payload });
  assert.equal(r2.ok, true);
  assert.equal(r2.data.kodeTiket, r1.data.kodeTiket);
  assert.equal(r2.data.duplicate, true);
  assert.equal(gs._sentEmails.length, 1);

  // Honeypot diisi bot -> ditolak
  const bot = callPost({ action: 'public.rfq.create', payload: { ...payload, reqId: 'req-bot', _hp: 'http://spam' } });
  assert.equal(bot.ok, false);
  assert.equal(bot.error.code, 'INVALID_INPUT');
});

test('Endpoint admin.* ditolak tanpa token valid dan berfungsi penuh setelah login', () => {
  const { callGet, callPost } = createApiSandbox();

  const unauth = callPost({ action: 'admin.dashboard', payload: {} });
  assert.equal(unauth.ok, false);
  assert.equal(unauth.error.code, 'UNAUTHORIZED');

  const login = callPost({ action: 'auth.google', payload: { idToken: 'aaa.bbb.ccc' } });
  assert.equal(login.ok, true);
  const token = login.data.token;

  // Buat transaksi Invoice dengan hitungan server-side & QR HMAC
  const txRes = callPost({
    action: 'admin.transaksi.save',
    _token: token,
    payload: {
      jenisDokumen: 'Invoice',
      sektor: 'pengadaan',
      namaKlien: 'Budi Santoso',
      instansi: 'Dinas Perdagangan',
      pajakPersen: 11,
      statusBayar: 'Lunas',
      items: [{ nama: 'Pengadaan ATK', qty: 2, satuan: 'paket', harga: 10000000 }]
    }
  });
  assert.equal(txRes.ok, true);
  assert.match(txRes.data.kodeDokumen, /^INV-\d{4}-0001$/);
  assert.equal(txRes.data.subtotal, 20000000);
  assert.equal(txRes.data.pajakNominal, 2200000);
  assert.equal(txRes.data.total, 22200000);
  assert.ok(txRes.data.qrSig.length === 18);

  // Verifikasi QR publik: valid & tolak tanda tangan palsu
  const verOk = callGet({ action: 'public.verify', code: txRes.data.kodeDokumen, sig: txRes.data.qrSig });
  assert.equal(verOk.ok, true);
  assert.equal(verOk.data.valid, true);
  assert.equal(verOk.data.total, 22200000);
  assert.equal(verOk.data.catatan, undefined);

  const verBad = callGet({ action: 'public.verify', code: txRes.data.kodeDokumen, sig: 'PALSU0000000000000' });
  assert.equal(verBad.ok, true);
  assert.equal(verBad.data.valid, false);

  // Katalog menolak javascript: URL
  const badUrl = callPost({
    action: 'admin.katalog.save',
    _token: token,
    payload: { sektor: 'kopi', nama: 'Test XSS', ringkasan: 'desc', gambarUrl: 'javascript:alert(1)' }
  });
  assert.equal(badUrl.ok, false);
  assert.equal(badUrl.error.code, 'INVALID_INPUT');

  // CMS update & cek dashboard
  const cms = callPost({
    action: 'admin.cms.save',
    _token: token,
    payload: { whatsapp: '0819-8888-7777', unknownKey: 'ignored' }
  });
  assert.equal(cms.ok, true);
  assert.deepEqual(cms.data.updatedKeys, ['whatsapp']);

  const dash = callPost({ action: 'admin.dashboard', _token: token, payload: {} });
  assert.equal(dash.ok, true);
  assert.equal(dash.data.pengaturan.whatsapp, '6281988887777');
  assert.equal(dash.data.kpi.invoiceLunas, 1);
});

test('Email throttle menahan notifikasi setelah 10 email dalam 10 menit dan global burst membatasi spam RFQ', () => {
  const { gs, callPost } = createApiSandbox();
  for (let i = 1; i <= 12; i++) {
    const r = callPost({
      action: 'public.rfq.create',
      payload: {
        reqId: 'burst-' + i,
        namaPemohon: 'User ' + i,
        instansi: 'PT Test ' + i,
        jenisKlien: 'Swasta',
        telepon: '0812000000' + String(i).padStart(2, '0'),
        sektor: 'kopi',
        detailKebutuhan: 'Order kopi test ' + i
      }
    });
    assert.equal(r.ok, true);
  }
  // Hanya maks 10 email yang dikirim meski 12 RFQ masuk
  assert.equal(gs._sentEmails.length, 10);
});
