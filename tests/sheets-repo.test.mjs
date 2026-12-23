import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import path from 'node:path';

const ROOT = path.resolve('d:/01. CUSTOM WEBAPP/01. COMPANY PROFILE PT. AMIN GROUP MANDIRI + BUSINNES');

function createFakeSheet(name, initialRows = []) {
  const rows = initialRows.map(r => [...r]);
  return {
    getName: () => name,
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
            for (let c = 0; c < numCols; c++) {
              line.push(src[col - 1 + c] !== undefined ? src[col - 1 + c] : '');
            }
            out.push(line);
          }
          return out;
        },
        setValues(matrix) {
          for (let r = 0; r < matrix.length; r++) {
            const idx = row - 1 + r;
            if (!rows[idx]) rows[idx] = [];
            for (let c = 0; c < matrix[r].length; c++) {
              rows[idx][col - 1 + c] = matrix[r][c];
            }
          }
        },
        setFontWeight() {}
      };
    },
    _rows: rows
  };
}

function createGasSandbox() {
  const sheets = new Map();
  const propsStore = { SPREADSHEET_ID: 'fake-ss-id' };
  const cacheStore = new Map();
  let lockCount = 0;

  const fakeSS = {
    getSheetByName: name => sheets.get(name) || null,
    insertSheet(name) {
      const s = createFakeSheet(name);
      sheets.set(name, s);
      return s;
    }
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    isFinite,
    parseInt,
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => ({ ...propsStore }),
        getProperty: k => (k in propsStore ? propsStore[k] : null),
        setProperty: (k, v) => { propsStore[k] = String(v); },
        setProperties: (obj) => { Object.entries(obj).forEach(([k, v]) => { propsStore[k] = String(v); }); }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => (cacheStore.has(k) ? cacheStore.get(k) : null),
        put: (k, v) => { cacheStore.set(k, String(v)); },
        remove: k => { cacheStore.delete(k); }
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => { lockCount++; return true; },
        releaseLock: () => { lockCount--; }
      })
    },
    SpreadsheetApp: {
      openById: () => fakeSS,
      getActiveSpreadsheet: () => fakeSS
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_alg, str) => crypto.createHash('sha256').update(String(str), 'utf8').digest(),
      base64EncodeWebSafe: buf => Buffer.from(buf).toString('base64url')
    },
    _sheets: sheets,
    _props: propsStore,
    _getLockBalance: () => lockCount
  };

  vm.createContext(sandbox);
  for (const file of ['Config.gs', 'SheetsRepo.gs', 'Setup.gs']) {
    const code = fs.readFileSync(path.join(ROOT, 'backend', file), 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  }
  return sandbox;
}

test('safeCell_ mencegah formula injection dan unquoteSafeCell_ memulihkan tampilan', () => {
  const gs = createGasSandbox();
  assert.equal(gs.safeCell_('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(gs.safeCell_('+62812000'), "'+62812000");
  assert.equal(gs.safeCell_('-100'), "'-100");
  assert.equal(gs.safeCell_('@cmd'), "'@cmd");
  assert.equal(gs.safeCell_('PT Amin Group Mandiri'), 'PT Amin Group Mandiri');
  assert.equal(gs.safeCell_(150000), 150000);
  assert.equal(gs.unquoteSafeCell_("'+62812000"), '+62812000');
});

test('constantTimeEqual_ akurat dan aman terhadap beda panjang', () => {
  const gs = createGasSandbox();
  assert.equal(gs.constantTimeEqual_('abc123', 'abc123'), true);
  assert.equal(gs.constantTimeEqual_('abc123', 'abc124'), false);
  assert.equal(gs.constantTimeEqual_('abc', 'abcd'), false);
});

test('buildHeaderMap_ menolak header duplikat', () => {
  const gs = createGasSandbox();
  assert.throws(() => gs.buildHeaderMap_(['id', 'nama', 'id']), /duplikat/i);
});

test('setupDatabaseSheets membuat 6 sheet kanonik dan seed data PT AGM secara idempoten', () => {
  const gs = createGasSandbox();
  gs.setupDatabaseSheets();
  assert.equal(gs._sheets.size, 6);
  const pengaturan = gs.repoList_('Pengaturan');
  const katalog = gs.repoList_('Katalog');
  const portofolio = gs.repoList_('Portofolio');
  assert.equal(pengaturan.length, 10);
  assert.equal(katalog.length, 12);
  assert.equal(portofolio.length, 5);

  // Panggilan kedua tidak menduplikasi data
  gs.setupDatabaseSheets();
  assert.equal(gs.repoList_('Katalog').length, 12);
  assert.equal(gs._getLockBalance(), 0);
});

test('repoUpdateById_ menegakkan optimistic concurrency (version mismatch ditolak)', () => {
  const gs = createGasSandbox();
  gs.setupDatabaseSheets();
  const updated = gs.repoUpdateById_('Katalog', 'CAT-001', { nama: 'Kopi Arabika Gayo' }, 1);
  assert.equal(updated.version, 2);
  assert.equal(updated.nama, 'Kopi Arabika Gayo');

  assert.throws(
    () => gs.repoUpdateById_('Katalog', 'CAT-001', { nama: 'Stale Write' }, 1),
    err => err.appCode === 'CONFLICT'
  );
  assert.equal(gs._getLockBalance(), 0);
});

test('repoNextSequenceUnlocked_ menghasilkan nomor tiket berurutan', () => {
  const gs = createGasSandbox();
  gs.setupDatabaseSheets();
  const y = new Date().getFullYear();
  const seq1 = gs.repoNextSequenceUnlocked_('Permintaan', 'kodeTiket', 'RFQ');
  assert.equal(seq1, `RFQ-${y}-0001`);
  gs.repoInsert_('Permintaan', {
    id: 'REQ-1', kodeTiket: seq1, reqId: 'r1', tanggal: '2026-12-23',
    sektor: 'kopi', namaPemohon: 'Budi', instansi: 'CV Kopi', jenisKlien: 'Swasta',
    telepon: '+6281234', email: 'b@c.id', itemTerkait: 'Arabika', detailKebutuhan: '50kg',
    status: 'Baru', catatanAdmin: '', version: 1, updatedAt: gs.nowIso_()
  });
  const seq2 = gs.repoNextSequenceUnlocked_('Permintaan', 'kodeTiket', 'RFQ');
  assert.equal(seq2, `RFQ-${y}-0002`);
  // Pastikan formula-injection guard di telepon (+62...) bekerja saat disimpan & dipulihkan saat dibaca
  const savedRaw = gs._sheets.get('Permintaan')._rows[1][8];
  assert.equal(savedRaw, "'+6281234");
  const readBack = gs.repoFindByField_('Permintaan', 'kodeTiket', seq1);
  assert.equal(readBack.telepon, '+6281234');
});

test('setEmergencyCredentials menyimpan hash + salt tanpa plain password', () => {
  const gs = createGasSandbox();
  gs.setEmergencyCredentials('admin.agm', 'SandiKuat#2026');
  assert.equal(gs._props.EMERGENCY_USERNAME, 'admin.agm');
  assert.ok(gs._props.EMERGENCY_SALT.length >= 16);
  assert.ok(gs._props.EMERGENCY_PASS_HASH.length >= 32);
  assert.notEqual(gs._props.EMERGENCY_PASS_HASH, 'SandiKuat#2026');
});
