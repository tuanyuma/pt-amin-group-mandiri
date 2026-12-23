/**
 * Setup.gs — Inisialisasi awal Script Properties dan 6 Sheet Database
 * PT. Amin Group Mandiri (PT AGM).
 *
 * Cara pakai dari editor Apps Script (sekali saat instalasi):
 * 1. Jalankan setupProjectProperties() untuk membangkitkan SESSION_SECRET & QR_HMAC_SECRET.
 * 2. Isi SPREADSHEET_ID, ADMIN_EMAILS, GOOGLE_CLIENT_ID, NOTIFY_EMAIL di Project Settings -> Script Properties.
 * 3. Jalankan setEmergencyCredentials('admin.agm', 'KataSandiKuatAnda!') sekali untuk set login darurat.
 * 4. Jalankan setupDatabaseSheets() untuk membuat 6 sheet beserta data awal PT AGM.
 */

function setupProjectProperties() {
  var props = PropertiesService.getScriptProperties();
  var updates = {};

  if (!props.getProperty('SESSION_SECRET')) {
    updates.SESSION_SECRET = generateRandomSecret_();
  }
  if (!props.getProperty('QR_HMAC_SECRET')) {
    updates.QR_HMAC_SECRET = generateRandomSecret_();
  }
  if (Object.keys(updates).length > 0) {
    props.setProperties(updates, false);
    resetPropMemo_();
  }

  var required = ['SPREADSHEET_ID', 'ADMIN_EMAILS', 'GOOGLE_CLIENT_ID', 'NOTIFY_EMAIL', 'EMERGENCY_USERNAME', 'EMERGENCY_PASS_HASH'];
  var missing = required.filter(function (k) { return !props.getProperty(k); });
  Logger.log('SESSION_SECRET & QR_HMAC_SECRET siap.');
  if (missing.length > 0) {
    Logger.log('Properti yang masih perlu diisi di Script Properties: ' + missing.join(', '));
  } else {
    Logger.log('Seluruh Script Properties utama sudah terisi lengkap.');
  }
}

function generateRandomSecret_() {
  var raw = Utilities.getUuid() + ':' + Date.now() + ':' + Math.random() + ':' + Utilities.getUuid();
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes);
}

/**
 * Mengatur kredensial Login Darurat (tersembunyi) secara aman dengan Salt + Hash 1000 iterasi.
 * Jalankan dari editor Apps Script; jangan simpan password di file kode.
 */
function setEmergencyCredentials(username, plainPassword) {
  var user = String(username || '').trim();
  var pass = String(plainPassword || '');
  if (user.length < 4) throw makeAppError_('INVALID_INPUT', 'Username minimal 4 karakter.');
  if (pass.length < 10) throw makeAppError_('INVALID_INPUT', 'Kata sandi darurat minimal 10 karakter.');

  var salt = generateRandomSecret_().slice(0, 24);
  var hash = hashPasswordIterated_(salt, pass);
  PropertiesService.getScriptProperties().setProperties({
    EMERGENCY_USERNAME: user,
    EMERGENCY_SALT: salt,
    EMERGENCY_PASS_HASH: hash
  }, false);
  resetPropMemo_();
  Logger.log('Kredensial login darurat berhasil disimpan (password di-hash + salt).');
}

function hashPasswordIterated_(salt, password) {
  var data = String(salt) + ':' + String(password);
  for (var i = 0; i < 1000; i++) {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, data, Utilities.Charset.UTF_8);
    data = Utilities.base64EncodeWebSafe(digest);
  }
  return data;
}

/**
 * Membuat 6 sheet kanonik secara idempoten + mengisi data awal PT AGM jika masih kosong.
 */
function setupDatabaseSheets() {
  var ss = getSpreadsheet_();
  var sheetNames = Object.keys(AGM_SCHEMA_);

  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var headers = AGM_SCHEMA_[name];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  }

  seedInitialPengaturan_();
  seedInitialKatalog_();
  seedInitialPortofolio_();
  bumpPublicCacheVersion_();
  Logger.log('Setup 6 sheet PT. Amin Group Mandiri selesai.');
}

function seedInitialPengaturan_() {
  var existing = repoList_(AGM_SHEETS_.PENGATURAN);
  if (existing.length > 0) return;

  var now = nowIso_();
  var defaults = [
    ['namaPerusahaan', 'PT. Amin Group Mandiri (PT AGM)', 'identitas'],
    ['tagline', 'Perusahaan bergerak di bidang Penjualan Barang dan Jasa untuk Swasta maupun Pemerintah, Penyelenggaraan Event, Rental Peralatan Khusus dan Kendaraan, serta Supplier Produk Kopi Arabika & Robusta terpercaya.', 'identitas'],
    ['profilLengkap', 'PT Amin Group Mandiri merupakan perusahaan multi-sektor yang bergerak di bidang penjualan barang dan jasa untuk sektor swasta maupun instansi pemerintah, penyelenggaraan event profesional, penyewaan peralatan khusus dan kendaraan operasional, serta supplier kopi Arabika dan Robusta dalam bentuk bahan baku dan bahan jadi yang sangat terpercaya.', 'identitas'],
    ['whatsapp', '6281200000000', 'kontak'],
    ['whatsappDisplay', '+62 812-0000-0000', 'kontak'],
    ['email', 'halo@amingroupmandiri.co.id', 'kontak'],
    ['alamat', 'Jl. Contoh Bisnis Mandiri No. 10, Indonesia', 'kontak'],
    ['jamOperasional', 'Senin – Sabtu, 08.00 – 17.00 WITA', 'kontak'],
    ['legalitas', 'NIB: 0000000000000 · Siap Pengadaan B2B & B2G', 'identitas'],
    ['logoUrl', '', 'identitas']
  ];

  var rows = defaults.map(function (d) {
    return { kunci: d[0], nilai: d[1], kategori: d[2], updatedAt: now, updatedBy: 'setup' };
  });
  repoUpsertByKey_(AGM_SHEETS_.PENGATURAN, 'kunci', rows);
}

function seedInitialKatalog_() {
  var existing = repoList_(AGM_SHEETS_.KATALOG);
  if (existing.length > 0) return;

  var now = nowIso_();
  var items = [
    ['CAT-001', 'kopi', 'Bahan Baku', 'Kopi Arabika Green Bean', 'Biji kopi mentah Arabika sortasi grade pilihan untuk roastery, industri, dan distributor.', 'Sortasi kadar air terkontrol, MOQ fleksibel', 'per kg', 'Hubungi / kg', 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=600&q=75', '["baku","unggulan"]', true, true, 1],
    ['CAT-002', 'kopi', 'Bahan Baku', 'Kopi Robusta Green Bean', 'Biji mentah Robusta berkarakter tebal dan stabil untuk pasokan grosir dan pabrik kopi.', 'Grade komersial & pilihan, siap kontrak', 'per kg', 'Hubungi / kg', 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=600&q=75', '["baku"]', false, true, 2],
    ['CAT-003', 'kopi', 'Bahan Baku', 'Arabika & Robusta Roasted Bean', 'Biji kopi sangrai segar profil medium hingga dark untuk kafe, hotel, dan restoran.', 'Kemasan valve one-way 1 kg', 'per kg', 'Rp 145.000+', 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=600&q=75', '["baku","unggulan"]', true, true, 3],
    ['CAT-004', 'kopi', 'Bahan Jadi', 'Kopi Bubuk & Kemasan Siap Seduh', 'Produk kopi bahan jadi Arabika & Robusta siap seduh untuk kantor, instansi, dan retail.', 'Siap distribusi B2B, hampers, & retail', 'per pack', 'Rp 65.000+', 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=75', '["jadi","b2g"]', false, true, 4],
    ['CAT-005', 'pengadaan', 'Swasta & Pemerintah', 'Pengadaan ATK & Perangkat Kantor', 'Suplai perlengkapan kantor, perangkat kerja, dan kebutuhan rutin swasta maupun dinas.', 'Dokumen penawaran & invoice resmi ber-QR', 'sesuai RAB', 'Sesuai RAB', 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=600&q=75', '["b2g","unggulan"]', true, true, 5],
    ['CAT-006', 'pengadaan', 'Swasta & Pemerintah', 'Penjualan Barang Operasional Proyek', 'Pengadaan material dan perlengkapan operasional sesuai spesifikasi tender atau PO.', 'Skema B2B & B2G tertib administrasi', 'sesuai RAB', 'Sesuai RAB', 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=600&q=75', '["b2g"]', false, true, 6],
    ['CAT-007', 'pengadaan', 'Jasa', 'Layanan Jasa & Dukungan Teknis', 'Jasa pendukung operasional perusahaan dan instansi dengan jadwal kerja terukur.', 'Kontrak berkala atau berbasis proyek', 'per proyek', 'Kontrak / Proyek', 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=600&q=75', '["b2g"]', false, true, 7],
    ['CAT-008', 'event', 'Event Instansi', 'Event Seminar & Rapat Kerja Instansi', 'Penyelenggaraan rapat kerja, forum resmi, dan seminar lengkap dengan tata panggung & audio.', 'End-to-end event organizer & dokumentasi', 'per acara', 'Paket Custom', 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=600&q=75', '["b2g","unggulan"]', true, true, 8],
    ['CAT-009', 'event', 'Event Korporasi', 'Corporate Gathering & Pameran', 'Konsep acara, booth pameran, produksi visual, lighting, dan dokumentasi profesional.', 'Tim teknis & manajemen rundown penuh', 'per acara', 'Paket Custom', 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=600&q=75', '["unggulan"]', true, true, 9],
    ['CAT-010', 'rental', 'Kendaraan', 'Rental Kendaraan Operasional (MPV/SUV)', 'Armada operasional terawat untuk mobilitas proyek, kunjungan dinas, dan korporasi.', 'Opsi lepas kunci atau dengan pengemudi', 'harian / bln', 'Harian / Bulanan', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=600&q=75', '["b2g","unggulan"]', true, true, 10],
    ['CAT-011', 'rental', 'Kendaraan VIP', 'Rental Kendaraan VIP & Tamu Resmi', 'Unit eksekutif bersih dengan pengemudi berpengalaman untuk tamu VIP dan acara resmi.', 'Termasuk pengemudi & inspeksi berkala', 'harian / event', 'Harian / Event', 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=600&q=75', '["b2g"]', false, true, 11],
    ['CAT-012', 'rental', 'Peralatan Khusus', 'Rental Peralatan Khusus Proyek & Event', 'Penyewaan genset, perlengkapan teknis lapangan, tenda rigging, dan peralatan khusus lainnya.', 'Siap pasang beserta teknisi operator', 'harian / proyek', 'Harian / Proyek', 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=75', '["b2g"]', false, true, 12]
  ];

  var rows = items.map(function (it) {
    return {
      id: it[0], sektor: it[1], subkategori: it[2], nama: it[3], ringkasan: it[4],
      spesifikasi: it[5], satuan: it[6], hargaLabel: it[7], gambarUrl: it[8],
      tagsJson: it[9], unggulan: it[10], aktif: it[11], urutan: it[12], version: 1, updatedAt: now
    };
  });
  repoUpsertByKey_(AGM_SHEETS_.KATALOG, 'id', rows);
}

function seedInitialPortofolio_() {
  var existing = repoList_(AGM_SHEETS_.PORTOFOLIO);
  if (existing.length > 0) return;

  var now = nowIso_();
  var items = [
    ['PRT-001', 'kopi', 'Suplai Kopi B2B', 'Mitra Kedai & Roastery', '2026', 'Indonesia', 'Arabika & Robusta bahan baku', 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=520&q=75', true, 1],
    ['PRT-002', 'pengadaan', 'Pengadaan B2G', 'Instansi Pemerintah Daerah', '2026', 'Indonesia', 'Barang & jasa instansi resmi', 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=520&q=75', true, 2],
    ['PRT-003', 'event', 'Event Korporasi', 'Perusahaan Swasta Nasional', '2026', 'Indonesia', 'Seminar & seremonial terpadu', 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=520&q=75', true, 3],
    ['PRT-004', 'rental', 'Armada Operasional', 'Divisi Operasional Proyek', '2026', 'Indonesia', 'Rental kendaraan harian & kontrak', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=520&q=75', true, 4],
    ['PRT-005', 'rental', 'Peralatan Khusus', 'Panitia Pameran & Proyek', '2026', 'Indonesia', 'Dukungan teknis proyek & acara', 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=520&q=75', true, 5]
  ];

  var rows = items.map(function (it) {
    return {
      id: it[0], sektor: it[1], judul: it[2], klien: it[3], tahun: it[4], lokasi: it[5],
      ringkasan: it[6], gambarUrl: it[7], aktif: it[8], urutan: it[9], version: 1, updatedAt: now
    };
  });
  repoUpsertByKey_(AGM_SHEETS_.PORTOFOLIO, 'id', rows);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    setupProjectProperties,
    setEmergencyCredentials,
    hashPasswordIterated_,
    setupDatabaseSheets
  };
}
