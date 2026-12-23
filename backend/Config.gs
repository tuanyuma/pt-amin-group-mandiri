/**
 * Config.gs — Konfigurasi inti, Script Properties memoized, konstanta skema,
 * dan utilitas dasar keamanan untuk backend PT. Amin Group Mandiri (PT AGM).
 *
 * Aturan Keras:
 * - Nol secret literal di kode. Semua rahasia wajib di Script Properties.
 * - Fungsi berakhiran "_" bersifat privat di Google Apps Script.
 */

var AGM_PROP_MEMO_ = null;

var AGM_SHEETS_ = {
  PENGATURAN: 'Pengaturan',
  KATALOG: 'Katalog',
  PORTOFOLIO: 'Portofolio',
  PERMINTAAN: 'Permintaan',
  TRANSAKSI: 'Transaksi',
  AUDIT: 'AuditLog'
};

var AGM_SCHEMA_ = {
  Pengaturan: ['kunci', 'nilai', 'kategori', 'updatedAt', 'updatedBy'],
  Katalog: [
    'id', 'sektor', 'subkategori', 'nama', 'ringkasan', 'spesifikasi',
    'satuan', 'hargaLabel', 'gambarUrl', 'tagsJson', 'unggulan',
    'aktif', 'urutan', 'version', 'updatedAt'
  ],
  Portofolio: [
    'id', 'sektor', 'judul', 'klien', 'tahun', 'lokasi',
    'ringkasan', 'gambarUrl', 'aktif', 'urutan', 'version', 'updatedAt'
  ],
  Permintaan: [
    'id', 'kodeTiket', 'reqId', 'tanggal', 'sektor', 'namaPemohon',
    'instansi', 'jenisKlien', 'telepon', 'email', 'itemTerkait',
    'detailKebutuhan', 'status', 'catatanAdmin', 'version', 'updatedAt'
  ],
  Transaksi: [
    'id', 'kodeDokumen', 'jenisDokumen', 'permintaanId', 'reqId', 'tanggal',
    'sektor', 'namaKlien', 'instansi', 'itemsJson', 'subtotal', 'pajakPersen',
    'pajakNominal', 'total', 'statusBayar', 'catatan', 'qrSig',
    'dibuatOleh', 'version', 'updatedAt'
  ],
  AuditLog: ['id', 'waktu', 'aktor', 'metodeAuth', 'aksi', 'target', 'ringkasan']
};

var AGM_SECTORS_ = ['kopi', 'pengadaan', 'event', 'rental'];
var AGM_RFQ_STATUSES_ = ['Baru', 'Diproses', 'Penawaran Dikirim', 'Deal / Selesai', 'Batal'];
var AGM_TX_TYPES_ = ['Penawaran', 'Invoice'];
var AGM_TX_STATUSES_ = ['Draft', 'Terkirim', 'DP', 'Lunas', 'Batal'];
var AGM_CACHE_VER_KEY_ = 'agm_pub_cache_ver';

function resetPropMemo_() {
  AGM_PROP_MEMO_ = null;
}

function getProp_(key, fallback) {
  if (!AGM_PROP_MEMO_) {
    AGM_PROP_MEMO_ = PropertiesService.getScriptProperties().getProperties() || {};
  }
  return Object.prototype.hasOwnProperty.call(AGM_PROP_MEMO_, key)
    ? String(AGM_PROP_MEMO_[key])
    : (fallback !== undefined ? fallback : '');
}

function requireProp_(key) {
  var val = getProp_(key, '').trim();
  if (!val) {
    throw makeAppError_('CONFIG_ERROR', 'Konfigurasi server belum lengkap (' + key + ').');
  }
  return val;
}

function makeAppError_(code, message) {
  var err = new Error(message || 'Terjadi kesalahan aplikasi.');
  err.appCode = code || 'INTERNAL_ERROR';
  return err;
}

function constantTimeEqual_(a, b) {
  var sa = String(a === undefined || a === null ? '' : a);
  var sb = String(b === undefined || b === null ? '' : b);
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Mencegah formula injection di Google Sheets (=, +, -, @, tab, CR di awal string).
 */
function safeCell_(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  var s = String(val);
  if (/^[\s\t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function unquoteSafeCell_(val) {
  if (typeof val !== 'string') return val;
  if (val.length > 1 && val.charAt(0) === "'" && /^[\s\t\r\n]*[=+\-@]/.test(val.slice(1))) {
    return val.slice(1);
  }
  return val;
}

function nowIso_() {
  return new Date().toISOString();
}

function newId_(prefix) {
  var raw = typeof Utilities !== 'undefined' && Utilities.getUuid
    ? Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase()
    : Math.random().toString(36).slice(2, 12).toUpperCase();
  return String(prefix || 'ID') + '-' + raw;
}

function toBool_(val) {
  if (typeof val === 'boolean') return val;
  var s = String(val || '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'ya' || s === 'aktif';
}

function clampString_(val, maxLen) {
  var s = String(val === undefined || val === null ? '' : val).trim();
  return maxLen && s.length > maxLen ? s.slice(0, maxLen) : s;
}

function getPublicCacheVersion_() {
  try {
    var v = CacheService.getScriptCache().get(AGM_CACHE_VER_KEY_);
    return v || 'v1';
  } catch (e) {
    return 'v1';
  }
}

function bumpPublicCacheVersion_() {
  try {
    var next = 'v' + Date.now();
    CacheService.getScriptCache().put(AGM_CACHE_VER_KEY_, next, 21600);
    return next;
  } catch (e) {
    return 'v1';
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    AGM_SHEETS_,
    AGM_SCHEMA_,
    AGM_SECTORS_,
    AGM_RFQ_STATUSES_,
    AGM_TX_TYPES_,
    AGM_TX_STATUSES_,
    resetPropMemo_,
    getProp_,
    requireProp_,
    makeAppError_,
    constantTimeEqual_,
    safeCell_,
    unquoteSafeCell_,
    nowIso_,
    newId_,
    toBool_,
    clampString_,
    getPublicCacheVersion_,
    bumpPublicCacheVersion_
  };
}
