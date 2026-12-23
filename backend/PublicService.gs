/**
 * PublicService.gs — Endpoint layanan publik PT. Amin Group Mandiri (PT AGM):
 * - public.bootstrap (cached 1-call: pengaturan publik, katalog aktif, portofolio aktif)
 * - public.rfq.create (idempoten reqId, anti-spam honeypot, LockService, WA + Email)
 * - public.verify (verifikasi keaslian QR HMAC dokumen PDF tanpa bocor data pribadi)
 */

var AGM_PUBLIC_BOOT_TTL_SEC_ = 180;

function isSafeHttpUrl_(url) {
  var s = String(url || '').trim();
  if (!s) return true;
  return /^https?:\/\/[^\s"'<>]+$/i.test(s);
}

function parseJsonArraySafe_(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    var parsed = JSON.parse(String(raw || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function signDocumentQr_(kodeDokumen, jenisDokumen, total, tanggal) {
  var secret = requireProp_('QR_HMAC_SECRET');
  var canonical = [
    String(kodeDokumen || '').trim(),
    String(jenisDokumen || '').trim(),
    String(Math.round(Number(total || 0))),
    String(tanggal || '').trim()
  ].join('|');
  var full = hmacSignBase64Url_(canonical, secret);
  return full.slice(0, 18).toUpperCase();
}

function getPublicBootstrap_(nocache) {
  var ver = getPublicCacheVersion_();
  var cacheKey = 'agm_boot_' + ver;
  var cache = CacheService.getScriptCache();

  if (String(nocache || '') !== '1') {
    var hit = cache.get(cacheKey);
    if (hit) {
      try { return JSON.parse(hit); } catch (e) {}
    }
  }

  var pengaturanRows = repoList_(AGM_SHEETS_.PENGATURAN);
  var pengaturan = {};
  for (var i = 0; i < pengaturanRows.length; i++) {
    var k = String(pengaturanRows[i].kunci || '').trim();
    if (k) pengaturan[k] = String(pengaturanRows[i].nilai || '');
  }

  var katalog = repoList_(AGM_SHEETS_.KATALOG)
    .filter(function (x) { return toBool_(x.aktif); })
    .sort(function (a, b) { return Number(a.urutan || 999) - Number(b.urutan || 999); })
    .map(function (x) {
      return {
        id: String(x.id || ''),
        sektor: String(x.sektor || ''),
        subkategori: String(x.subkategori || ''),
        nama: String(x.nama || ''),
        ringkasan: String(x.ringkasan || ''),
        spesifikasi: String(x.spesifikasi || ''),
        satuan: String(x.satuan || ''),
        hargaLabel: String(x.hargaLabel || ''),
        gambarUrl: isSafeHttpUrl_(x.gambarUrl) ? String(x.gambarUrl || '') : '',
        tags: parseJsonArraySafe_(x.tagsJson),
        unggulan: toBool_(x.unggulan),
        urutan: Number(x.urutan || 0)
      };
    });

  var portofolio = repoList_(AGM_SHEETS_.PORTOFOLIO)
    .filter(function (x) { return toBool_(x.aktif); })
    .sort(function (a, b) { return Number(a.urutan || 999) - Number(b.urutan || 999); })
    .map(function (x) {
      return {
        id: String(x.id || ''),
        sektor: String(x.sektor || ''),
        judul: String(x.judul || ''),
        klien: String(x.klien || ''),
        tahun: String(x.tahun || ''),
        lokasi: String(x.lokasi || ''),
        ringkasan: String(x.ringkasan || ''),
        gambarUrl: isSafeHttpUrl_(x.gambarUrl) ? String(x.gambarUrl || '') : '',
        urutan: Number(x.urutan || 0)
      };
    });

  var bundle = {
    version: ver,
    pengaturan: pengaturan,
    katalog: katalog,
    portofolio: portofolio
  };

  try {
    var serialized = JSON.stringify(bundle);
    if (serialized.length < 95000) {
      cache.put(cacheKey, serialized, AGM_PUBLIC_BOOT_TTL_SEC_);
    }
  } catch (e) {}

  return bundle;
}

function createPublicRfq_(payload) {
  var p = payload || {};
  // Honeypot anti-spam: jika field tersembunyi diisi bot, tolak aman
  if (String(p._hp || '').trim() !== '') {
    throw makeAppError_('INVALID_INPUT', 'Permintaan tidak dapat diproses.');
  }

  var nama = clampString_(p.namaPemohon || p.nama, 100);
  var instansi = clampString_(p.instansi, 120);
  var jenisKlien = clampString_(p.jenisKlien || 'Swasta / Korporasi', 60);
  var telepon = clampString_(p.telepon, 32);
  var email = clampString_(p.email, 120);
  var sektor = clampString_(p.sektor, 32).toLowerCase();
  var itemTerkait = clampString_(p.itemTerkait || p.item, 160);
  var detail = clampString_(p.detailKebutuhan || p.detail, 1200);
  var reqId = clampString_(p.reqId, 64) || newId_('REQID');

  if (!nama || !instansi || !telepon || !detail) {
    throw makeAppError_('INVALID_INPUT', 'Nama, perusahaan/instansi, nomor WhatsApp, dan rincian kebutuhan wajib diisi.');
  }
  if (AGM_SECTORS_.indexOf(sektor) === -1) {
    throw makeAppError_('INVALID_INPUT', 'Pilihan lini bisnis tidak valid.');
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw makeAppError_('INVALID_INPUT', 'Format alamat email tidak valid.');
  }

  // Rate limit global burst (maks 25 submit / 10 menit) + per nomor telepon (maks 4 / 10 menit)
  var phoneNorm = normalizeIndoPhone_(telepon);
  if (phoneNorm.length < 9) {
    throw makeAppError_('INVALID_INPUT', 'Nomor WhatsApp / telepon tidak valid.');
  }
  var cache = CacheService.getScriptCache();
  var globalRl = Number(cache.get('agm_rfq_global_10m') || 0);
  if (globalRl >= 25) {
    throw makeAppError_('RATE_LIMITED', 'Antrean permintaan sedang padat. Silakan hubungi WhatsApp resmi kami.');
  }
  var rlKey = 'agm_rfq_rl_' + phoneNorm.slice(-10);
  var rlCount = Number(cache.get(rlKey) || 0);
  if (rlCount >= 4) {
    throw makeAppError_('RATE_LIMITED', 'Terlalu banyak pengiriman dari nomor ini. Silakan hubungi WhatsApp resmi kami.');
  }

  var result = withScriptLock_(function () {
    // Idempotency check berdasarkan reqId
    var existing = repoFindByField_(AGM_SHEETS_.PERMINTAAN, 'reqId', reqId);
    if (existing) {
      return { record: existing, duplicate: true };
    }

    var kodeTiket = repoNextSequenceUnlocked_(AGM_SHEETS_.PERMINTAAN, 'kodeTiket', 'RFQ');
    var today = nowIso_().slice(0, 10);
    var rec = {
      id: newId_('RFQ'),
      kodeTiket: kodeTiket,
      reqId: reqId,
      tanggal: today,
      sektor: sektor,
      namaPemohon: nama,
      instansi: instansi,
      jenisKlien: jenisKlien,
      telepon: telepon,
      email: email,
      itemTerkait: itemTerkait,
      detailKebutuhan: detail,
      status: 'Baru',
      catatanAdmin: '',
      version: 1,
      updatedAt: nowIso_()
    };
    repoInsertUnlocked_(AGM_SHEETS_.PERMINTAAN, rec);
    return { record: rec, duplicate: false };
  });

  var rec = result.record;
  var emailRes = { sent: false, reason: 'DUPLICATE' };
  if (!result.duplicate) {
    cache.put('agm_rfq_global_10m', String(globalRl + 1), 600);
    cache.put(rlKey, String(rlCount + 1), 600);
    recordAudit_(nama + ' (' + instansi + ')', 'public', 'RFQ_CREATED', rec.kodeTiket, 'Sektor ' + rec.sektor + ': ' + (rec.itemTerkait || 'Permintaan umum'));
    emailRes = notifyNewRfqEmail_(rec);
  }

  var pengaturan = getPengaturanMapQuick_();
  var waTarget = pengaturan.whatsapp || '6281200000000';
  var waText = 'Halo PT. Amin Group Mandiri, saya ' + rec.namaPemohon + ' dari ' + rec.instansi + ' (' + rec.jenisKlien + ').\n' +
    'Nomor Tiket: ' + rec.kodeTiket + '\n' +
    'Lini Bisnis: ' + rec.sektor + '\n' +
    'Item: ' + (rec.itemTerkait || '-') + '\n' +
    'Detail: ' + rec.detailKebutuhan;

  return {
    id: rec.id,
    kodeTiket: rec.kodeTiket,
    tanggal: rec.tanggal,
    duplicate: result.duplicate,
    waUrl: buildWhatsAppUrl_(waTarget, waText),
    emailNotified: emailRes.sent
  };
}

function verifyDocumentPublic_(code, sig) {
  var kode = clampString_(code, 40).toUpperCase();
  var providedSig = clampString_(sig, 64).toUpperCase();
  if (!kode || !providedSig) {
    return { valid: false, reason: 'Kode dokumen dan tanda tangan QR wajib disertakan.' };
  }

  var cache = CacheService.getScriptCache();
  var cacheKey = 'agm_ver_' + kode + '_' + providedSig.slice(0, 18);
  var cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (e) {}
  }

  var verRl = Number(cache.get('agm_ver_rl_5m') || 0);
  if (verRl >= 60) {
    throw makeAppError_('RATE_LIMITED', 'Terlalu banyak permintaan verifikasi. Coba lagi beberapa menit lagi.');
  }
  cache.put('agm_ver_rl_5m', String(verRl + 1), 300);

  var tx = repoFindByField_(AGM_SHEETS_.TRANSAKSI, 'kodeDokumen', kode);
  if (!tx) {
    return { valid: false, reason: 'Dokumen tidak ditemukan dalam sistem PT. Amin Group Mandiri.' };
  }

  var expectedSig = signDocumentQr_(tx.kodeDokumen, tx.jenisDokumen, tx.total, tx.tanggal);
  var sigMatch = constantTimeEqual_(providedSig, expectedSig) && constantTimeEqual_(String(tx.qrSig || '').toUpperCase(), expectedSig);
  if (!sigMatch) {
    return { valid: false, reason: 'Tanda tangan QR tidak cocok atau dokumen telah dimodifikasi.' };
  }

  var verified = {
    valid: true,
    penerbit: 'PT. Amin Group Mandiri (PT AGM)',
    kodeDokumen: String(tx.kodeDokumen),
    jenisDokumen: String(tx.jenisDokumen),
    tanggal: String(tx.tanggal),
    sektor: String(tx.sektor),
    instansi: String(tx.instansi || tx.namaKlien || ''),
    total: Number(tx.total || 0),
    statusBayar: String(tx.statusBayar || '')
  };
  try { cache.put(cacheKey, JSON.stringify(verified), 120); } catch (e) {}
  return verified;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isSafeHttpUrl_,
    signDocumentQr_,
    getPublicBootstrap_,
    createPublicRfq_,
    verifyDocumentPublic_
  };
}
