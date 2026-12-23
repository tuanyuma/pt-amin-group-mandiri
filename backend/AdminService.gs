/**
 * AdminService.gs — Layanan operasional Admin PT. Amin Group Mandiri (PT AGM).
 * Seluruh fungsi di file ini hanya dipanggil setelah requireAdmin_(token) lolos di Code.gs.
 */

var AGM_CMS_ALLOWED_KEYS_ = [
  'namaPerusahaan', 'tagline', 'profilLengkap', 'whatsapp', 'whatsappDisplay',
  'email', 'alamat', 'jamOperasional', 'legalitas', 'logoUrl'
];

function getAdminDashboard_(actor) {
  var permintaan = repoList_(AGM_SHEETS_.PERMINTAAN).reverse();
  var transaksi = repoList_(AGM_SHEETS_.TRANSAKSI).reverse();
  var katalog = repoList_(AGM_SHEETS_.KATALOG).sort(function (a, b) {
    return Number(a.urutan || 999) - Number(b.urutan || 999);
  });
  var portofolio = repoList_(AGM_SHEETS_.PORTOFOLIO).sort(function (a, b) {
    return Number(a.urutan || 999) - Number(b.urutan || 999);
  });
  var pengaturanRows = repoList_(AGM_SHEETS_.PENGATURAN);
  var pengaturan = {};
  for (var i = 0; i < pengaturanRows.length; i++) {
    var k = String(pengaturanRows[i].kunci || '').trim();
    if (k) pengaturan[k] = String(pengaturanRows[i].nilai || '');
  }
  var audit = listRecentAudit_(50);

  // Hitung KPI ringkasan secara akurat di server
  var curMonth = nowIso_().slice(0, 7);
  var rfqBaru = 0;
  var rfqDeal = 0;
  var rfqResponded = 0;
  var sektorCounts = { kopi: 0, pengadaan: 0, event: 0, rental: 0 };

  for (var r = 0; r < permintaan.length; r++) {
    var st = String(permintaan[r].status || '');
    if (st === 'Baru') rfqBaru++;
    if (st !== 'Baru') rfqResponded++;
    if (st === 'Deal / Selesai') rfqDeal++;
    var sec = String(permintaan[r].sektor || '');
    if (Object.prototype.hasOwnProperty.call(sektorCounts, sec)) sektorCounts[sec]++;
  }

  var omzetBulanIni = 0;
  var omzetTotal = 0;
  var invoiceTotal = 0;
  var invoiceLunas = 0;
  var txAktif = 0;

  for (var t = 0; t < transaksi.length; t++) {
    var tx = transaksi[t];
    var totalNum = Number(tx.total || 0);
    var sb = String(tx.statusBayar || '');
    if (sb !== 'Batal') txAktif++;
    if (sb === 'Lunas' || sb === 'DP') {
      omzetTotal += totalNum;
      if (String(tx.tanggal || '').indexOf(curMonth) === 0) omzetBulanIni += totalNum;
    }
    if (String(tx.jenisDokumen) === 'Invoice' && sb !== 'Batal') {
      invoiceTotal++;
      if (sb === 'Lunas') invoiceLunas++;
    }
  }

  return {
    actor: actor,
    kpi: {
      rfqTotal: permintaan.length,
      rfqBaru: rfqBaru,
      rfqResponded: rfqResponded,
      rfqDeal: rfqDeal,
      closingRatio: permintaan.length ? Math.round((rfqDeal / permintaan.length) * 1000) / 10 : 0,
      txAktif: txAktif,
      omzetBulanIni: omzetBulanIni,
      omzetTotal: omzetTotal,
      invoiceTotal: invoiceTotal,
      invoiceLunas: invoiceLunas,
      lunasRatio: invoiceTotal ? Math.round((invoiceLunas / invoiceTotal) * 1000) / 10 : 0,
      katalogAktif: katalog.filter(function (c) { return toBool_(c.aktif); }).length,
      katalogTotal: katalog.length,
      sektorCounts: sektorCounts
    },
    permintaan: permintaan,
    transaksi: transaksi.map(function (tx) {
      return Object.assign({}, tx, { items: parseJsonArraySafe_(tx.itemsJson) });
    }),
    katalog: katalog.map(function (c) {
      return Object.assign({}, c, {
        tags: parseJsonArraySafe_(c.tagsJson),
        unggulan: toBool_(c.unggulan),
        aktif: toBool_(c.aktif)
      });
    }),
    portofolio: portofolio.map(function (p) {
      return Object.assign({}, p, { aktif: toBool_(p.aktif) });
    }),
    pengaturan: pengaturan,
    audit: audit
  };
}

function updateRfqStatus_(payload, actor) {
  var p = payload || {};
  var id = clampString_(p.id, 64);
  var status = clampString_(p.status, 40);
  var catatan = clampString_(p.catatanAdmin, 500);
  if (!id) throw makeAppError_('INVALID_INPUT', 'ID permintaan wajib diisi.');
  if (AGM_RFQ_STATUSES_.indexOf(status) === -1) {
    throw makeAppError_('INVALID_INPUT', 'Status RFQ tidak valid.');
  }

  var patch = { status: status };
  if (p.catatanAdmin !== undefined) patch.catatanAdmin = catatan;
  var updated = repoUpdateById_(AGM_SHEETS_.PERMINTAAN, id, patch, p.version);
  recordAudit_(actor.sub, actor.method, 'RFQ_STATUS', updated.kodeTiket || id, 'Status diubah ke ' + status);
  return updated;
}

function normalizeTxItems_(itemsRaw) {
  var list = Array.isArray(itemsRaw) ? itemsRaw : [];
  if (list.length === 0) {
    throw makeAppError_('INVALID_INPUT', 'Minimal 1 baris item pekerjaan/produk wajib diisi.');
  }
  var clean = [];
  var subtotal = 0;
  for (var i = 0; i < list.length; i++) {
    var it = list[i] || {};
    var nama = clampString_(it.nama || it.deskripsi, 180);
    var qty = Number(it.qty || 1);
    var satuan = clampString_(it.satuan || 'unit', 32);
    var harga = Number(it.harga || 0);
    if (!nama || !isFinite(qty) || qty <= 0 || !isFinite(harga) || harga < 0) {
      throw makeAppError_('INVALID_INPUT', 'Item baris ke-' + (i + 1) + ' tidak valid.');
    }
    var jumlah = Math.round(qty * harga);
    subtotal += jumlah;
    clean.push({ nama: nama, qty: qty, satuan: satuan, harga: Math.round(harga), jumlah: jumlah });
  }
  return { items: clean, subtotal: subtotal };
}

function saveTransaksi_(payload, actor) {
  var p = payload || {};
  var jenis = clampString_(p.jenisDokumen || 'Penawaran', 24);
  if (AGM_TX_TYPES_.indexOf(jenis) === -1) {
    throw makeAppError_('INVALID_INPUT', 'Jenis dokumen harus Penawaran atau Invoice.');
  }
  var sektor = clampString_(p.sektor, 32).toLowerCase();
  if (AGM_SECTORS_.indexOf(sektor) === -1) {
    throw makeAppError_('INVALID_INPUT', 'Lini bisnis transaksi tidak valid.');
  }
  var namaKlien = clampString_(p.namaKlien, 120);
  var instansi = clampString_(p.instansi || namaKlien, 140);
  if (!instansi) throw makeAppError_('INVALID_INPUT', 'Nama klien atau instansi wajib diisi.');

  var statusBayar = clampString_(p.statusBayar || 'Draft', 24);
  if (AGM_TX_STATUSES_.indexOf(statusBayar) === -1) {
    throw makeAppError_('INVALID_INPUT', 'Status pembayaran tidak valid.');
  }

  var parsedItems = normalizeTxItems_(p.items);
  var pajakPersen = Number(p.pajakPersen || 0);
  if (!isFinite(pajakPersen) || pajakPersen < 0 || pajakPersen > 30) {
    throw makeAppError_('INVALID_INPUT', 'Persentase pajak harus 0–30%.');
  }
  var pajakNominal = Math.round(parsedItems.subtotal * pajakPersen / 100);
  var total = parsedItems.subtotal + pajakNominal;
  var tanggal = clampString_(p.tanggal, 20) || nowIso_().slice(0, 10);
  var catatan = clampString_(p.catatan, 600);
  var id = clampString_(p.id, 64);

  if (id) {
    var updated = repoUpdateById_(AGM_SHEETS_.TRANSAKSI, id, function (current) {
      var qrSigUpd = signDocumentQr_(current.kodeDokumen, jenis, total, tanggal);
      return {
        jenisDokumen: jenis,
        tanggal: tanggal,
        sektor: sektor,
        namaKlien: namaKlien,
        instansi: instansi,
        itemsJson: JSON.stringify(parsedItems.items),
        subtotal: parsedItems.subtotal,
        pajakPersen: pajakPersen,
        pajakNominal: pajakNominal,
        total: total,
        statusBayar: statusBayar,
        catatan: catatan,
        qrSig: qrSigUpd
      };
    }, p.version);
    recordAudit_(actor.sub, actor.method, 'TX_UPDATED', updated.kodeDokumen, 'Total Rp ' + total + ' (' + statusBayar + ')');
    return Object.assign({}, updated, { items: parsedItems.items });
  }

  var reqId = clampString_(p.reqId, 64) || newId_('TXREQ');
  var prefix = jenis === 'Invoice' ? 'INV' : 'PNW';

  var saved = withScriptLock_(function () {
    var dup = repoFindByField_(AGM_SHEETS_.TRANSAKSI, 'reqId', reqId);
    if (dup) return dup;

    var kodeDokumen = repoNextSequenceUnlocked_(AGM_SHEETS_.TRANSAKSI, 'kodeDokumen', prefix);
    var qrSig = signDocumentQr_(kodeDokumen, jenis, total, tanggal);
    var rec = {
      id: newId_('TX'),
      kodeDokumen: kodeDokumen,
      jenisDokumen: jenis,
      permintaanId: clampString_(p.permintaanId, 64),
      reqId: reqId,
      tanggal: tanggal,
      sektor: sektor,
      namaKlien: namaKlien,
      instansi: instansi,
      itemsJson: JSON.stringify(parsedItems.items),
      subtotal: parsedItems.subtotal,
      pajakPersen: pajakPersen,
      pajakNominal: pajakNominal,
      total: total,
      statusBayar: statusBayar,
      catatan: catatan,
      qrSig: qrSig,
      dibuatOleh: actor.sub,
      version: 1,
      updatedAt: nowIso_()
    };
    repoInsertUnlocked_(AGM_SHEETS_.TRANSAKSI, rec);
    return rec;
  });

  recordAudit_(actor.sub, actor.method, 'TX_CREATED', saved.kodeDokumen, jenis + ' untuk ' + instansi + ' (Rp ' + total + ')');
  return Object.assign({}, saved, { items: parsedItems.items });
}

function saveKatalogItem_(payload, actor) {
  var p = payload || {};
  var sektor = clampString_(p.sektor, 32).toLowerCase();
  var nama = clampString_(p.nama, 140);
  var ringkasan = clampString_(p.ringkasan, 400);
  var gambarUrl = clampString_(p.gambarUrl, 500);
  if (AGM_SECTORS_.indexOf(sektor) === -1) throw makeAppError_('INVALID_INPUT', 'Sektor katalog tidak valid.');
  if (!nama || !ringkasan) throw makeAppError_('INVALID_INPUT', 'Nama dan ringkasan item wajib diisi.');
  if (!isSafeHttpUrl_(gambarUrl)) throw makeAppError_('INVALID_INPUT', 'URL gambar harus diawali http:// atau https://.');

  var tags = Array.isArray(p.tags) ? p.tags.map(function (t) { return clampString_(t, 24); }).filter(Boolean) : [];
  var id = clampString_(p.id, 64);
  var saved;

  if (id) {
    saved = repoUpdateById_(AGM_SHEETS_.KATALOG, id, {
      sektor: sektor,
      subkategori: clampString_(p.subkategori, 60),
      nama: nama,
      ringkasan: ringkasan,
      spesifikasi: clampString_(p.spesifikasi, 300),
      satuan: clampString_(p.satuan, 40),
      hargaLabel: clampString_(p.hargaLabel || 'Hubungi kami', 60),
      gambarUrl: gambarUrl,
      tagsJson: JSON.stringify(tags),
      unggulan: toBool_(p.unggulan),
      aktif: p.aktif === undefined ? true : toBool_(p.aktif),
      urutan: Number(p.urutan || 99)
    }, p.version);
    recordAudit_(actor.sub, actor.method, 'CATALOG_UPDATE', id, 'Edit item: ' + nama);
  } else {
    saved = {
      id: newId_('CAT'),
      sektor: sektor,
      subkategori: clampString_(p.subkategori, 60),
      nama: nama,
      ringkasan: ringkasan,
      spesifikasi: clampString_(p.spesifikasi, 300),
      satuan: clampString_(p.satuan, 40),
      hargaLabel: clampString_(p.hargaLabel || 'Hubungi kami', 60),
      gambarUrl: gambarUrl,
      tagsJson: JSON.stringify(tags),
      unggulan: toBool_(p.unggulan),
      aktif: p.aktif === undefined ? true : toBool_(p.aktif),
      urutan: Number(p.urutan || 99),
      version: 1,
      updatedAt: nowIso_()
    };
    repoInsert_(AGM_SHEETS_.KATALOG, saved);
    recordAudit_(actor.sub, actor.method, 'CATALOG_ADD', saved.id, 'Tambah item: ' + nama);
  }

  bumpPublicCacheVersion_();
  return Object.assign({}, saved, { tags: tags, unggulan: toBool_(saved.unggulan), aktif: toBool_(saved.aktif) });
}

function toggleKatalogItem_(payload, actor) {
  var p = payload || {};
  var id = clampString_(p.id, 64);
  if (!id) throw makeAppError_('INVALID_INPUT', 'ID katalog wajib diisi.');
  var aktif = toBool_(p.aktif);
  var updated = repoUpdateById_(AGM_SHEETS_.KATALOG, id, { aktif: aktif }, p.version);
  bumpPublicCacheVersion_();
  recordAudit_(actor.sub, actor.method, 'CATALOG_TOGGLE', id, (updated.nama || id) + ' -> ' + (aktif ? 'Aktif' : 'Nonaktif'));
  return Object.assign({}, updated, { aktif: aktif });
}

function savePortofolioItem_(payload, actor) {
  var p = payload || {};
  var sektor = clampString_(p.sektor, 32).toLowerCase();
  var judul = clampString_(p.judul, 140);
  var gambarUrl = clampString_(p.gambarUrl, 500);
  if (AGM_SECTORS_.indexOf(sektor) === -1) throw makeAppError_('INVALID_INPUT', 'Sektor portofolio tidak valid.');
  if (!judul) throw makeAppError_('INVALID_INPUT', 'Judul portofolio wajib diisi.');
  if (!isSafeHttpUrl_(gambarUrl)) throw makeAppError_('INVALID_INPUT', 'URL gambar harus diawali http:// atau https://.');

  var id = clampString_(p.id, 64);
  var saved;
  if (id) {
    saved = repoUpdateById_(AGM_SHEETS_.PORTOFOLIO, id, {
      sektor: sektor,
      judul: judul,
      klien: clampString_(p.klien, 120),
      tahun: clampString_(p.tahun, 10),
      lokasi: clampString_(p.lokasi, 80),
      ringkasan: clampString_(p.ringkasan, 240),
      gambarUrl: gambarUrl,
      aktif: p.aktif === undefined ? true : toBool_(p.aktif),
      urutan: Number(p.urutan || 99)
    }, p.version);
    recordAudit_(actor.sub, actor.method, 'PORTO_UPDATE', id, 'Edit portofolio: ' + judul);
  } else {
    saved = {
      id: newId_('PRT'),
      sektor: sektor,
      judul: judul,
      klien: clampString_(p.klien, 120),
      tahun: clampString_(p.tahun || String(new Date().getFullYear()), 10),
      lokasi: clampString_(p.lokasi || 'Indonesia', 80),
      ringkasan: clampString_(p.ringkasan, 240),
      gambarUrl: gambarUrl,
      aktif: p.aktif === undefined ? true : toBool_(p.aktif),
      urutan: Number(p.urutan || 99),
      version: 1,
      updatedAt: nowIso_()
    };
    repoInsert_(AGM_SHEETS_.PORTOFOLIO, saved);
    recordAudit_(actor.sub, actor.method, 'PORTO_ADD', saved.id, 'Tambah portofolio: ' + judul);
  }
  bumpPublicCacheVersion_();
  return Object.assign({}, saved, { aktif: toBool_(saved.aktif) });
}

function togglePortofolioItem_(payload, actor) {
  var p = payload || {};
  var id = clampString_(p.id, 64);
  if (!id) throw makeAppError_('INVALID_INPUT', 'ID portofolio wajib diisi.');
  var aktif = toBool_(p.aktif);
  var updated = repoUpdateById_(AGM_SHEETS_.PORTOFOLIO, id, { aktif: aktif }, p.version);
  bumpPublicCacheVersion_();
  recordAudit_(actor.sub, actor.method, 'PORTO_TOGGLE', id, (updated.judul || id) + ' -> ' + (aktif ? 'Aktif' : 'Nonaktif'));
  return Object.assign({}, updated, { aktif: aktif });
}

function saveCmsPengaturan_(payload, actor) {
  var p = payload || {};
  var now = nowIso_();
  var records = [];

  for (var i = 0; i < AGM_CMS_ALLOWED_KEYS_.length; i++) {
    var key = AGM_CMS_ALLOWED_KEYS_[i];
    if (!Object.prototype.hasOwnProperty.call(p, key)) continue;
    var val = clampString_(p[key], key === 'profilLengkap' ? 1500 : 400);
    if (key === 'logoUrl' && !isSafeHttpUrl_(val)) {
      throw makeAppError_('INVALID_INPUT', 'Logo URL harus diawali http:// atau https://.');
    }
    if (key === 'whatsapp' && val) {
      val = normalizeIndoPhone_(val);
    }
    var kategori = (key === 'whatsapp' || key === 'whatsappDisplay' || key === 'email' || key === 'alamat' || key === 'jamOperasional')
      ? 'kontak'
      : 'identitas';
    records.push({ kunci: key, nilai: val, kategori: kategori, updatedAt: now, updatedBy: actor.sub });
  }

  if (records.length === 0) {
    throw makeAppError_('INVALID_INPUT', 'Tidak ada field pengaturan valid yang dikirim.');
  }

  repoUpsertByKey_(AGM_SHEETS_.PENGATURAN, 'kunci', records);
  bumpPublicCacheVersion_();
  recordAudit_(actor.sub, actor.method, 'CMS_UPDATE', 'Pengaturan', 'Memperbarui ' + records.length + ' pengaturan profil');
  return { updatedKeys: records.map(function (r) { return r.kunci; }) };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getAdminDashboard_,
    updateRfqStatus_,
    saveTransaksi_,
    saveKatalogItem_,
    toggleKatalogItem_,
    savePortofolioItem_,
    togglePortofolioItem_,
    saveCmsPengaturan_
  };
}
