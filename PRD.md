# PRD — Company Profile & Sistem Bisnis PT. Amin Group Mandiri (PT AGM)

## Ringkasan
Website Company Profile publik yang modern dan ramah SEO sekaligus sistem operasional bisnis internal untuk **PT. Amin Group Mandiri (PT AGM)** — perusahaan multi-sektor di bidang penjualan barang & jasa (swasta & instansi pemerintah), penyelenggaraan event profesional, penyewaan peralatan khusus & kendaraan operasional, serta supplier kopi Arabika & Robusta (bahan baku & bahan jadi) terpercaya — dibangun dengan arsitektur **Hybrid Stack $0** (Frontend statis di GitHub/Cloudflare Pages + Backend Google Apps Script REST API + Database Google Sheets).

## Profil Resmi Perusahaan (Konten Inti)
- **Nama Perusahaan:** PT. Amin Group Mandiri (PT AGM)
- **Tagline / Ringkasan Singkat:** Perusahaan bergerak di bidang Penjualan Barang dan Jasa untuk Swasta maupun Pemerintah, Penyelenggaraan Event, Rental Peralatan Khusus dan Kendaraan, serta Supplier Produk Kopi Arabika & Robusta terpercaya.
- **Deskripsi Lengkap:** PT Amin Group Mandiri merupakan perusahaan multi-sektor yang bergerak di bidang penjualan barang dan jasa untuk sektor swasta maupun instansi pemerintah, penyelenggaraan event profesional, penyewaan peralatan khusus dan kendaraan operasional, serta supplier kopi Arabika dan Robusta dalam bentuk bahan baku dan bahan jadi yang sangat terpercaya.
- **4 Pilar Lini Bisnis:**
  1. **Supplier Kopi Arabika & Robusta** (Bahan Baku / Green Bean, Roasted Bean, dan Bahan Jadi / Kemasan Siap Seduh — B2B & Retail).
  2. **Penjualan Barang & Jasa (Swasta & Pemerintah)** (Pengadaan umum, alat kantor/operasional, kebutuhan proyek swasta & instansi pemerintah).
  3. **Penyelenggaraan Event Profesional** (Event Organizer untuk korporasi, pemerintahan, seremonial, seminar, dan pameran).
  4. **Rental Peralatan Khusus & Kendaraan Operasional** (Sewa mobil operasional/VIP dan penyewaan peralatan khusus proyek/event).

## Peran & Hak Akses
| Peran | Akses & Autentikasi | Boleh | Tidak boleh |
|---|---|---|---|
| **Pengunjung Publik** (Klien Swasta, Instansi Pemerintah, Pembeli Kopi) | Tanpa login | Melihat profil perusahaan, 4 lini bisnis, katalog produk/layanan, portofolio/galeri proyek, mengirim permintaan penawaran (RFQ) / order kopi / booking rental, menghubungi via WhatsApp, serta memverifikasi keaslian dokumen PDF (via QR) | Mengubah konten, melihat data klien lain, melihat transaksi internal |
| **Admin** (Internal PT AGM) | **Login Utama:** Akun Google (Google Sign-In, dicek terhadap allowlist email Admin di server). **Login Darurat (tersembunyi):** Username & Password (hash+salt di Script Properties) | Kelola profil & kontak perusahaan, kelola katalog 4 lini bisnis, kelola portofolio/galeri, kelola permintaan masuk (RFQ/Order/Booking), catat transaksi & ringkasan omzet, terbitkan & cetak PDF Surat Penawaran / Invoice resmi ber-QR, kirim notifikasi email/WA | Menjalankan aksi tulis tanpa token sesi HMAC valid |

## Fitur MVP (Versi 1)
| # | Peran | Fitur | Selesai jika |
|---|---|---|---|
| 1 | Publik | **Halaman Company Profile Multi-Sektor** (Hero, Profil PT AGM, 4 Pilar Bisnis, Keunggulan, Legalitas/Placeholder, Lokasi & Kontak, Tombol WA cepat) | Semua informasi resmi PT AGM tampil rapi di HP & Desktop, konten identitas terisi otomatis dari sheet `Pengaturan` |
| 2 | Publik | **Katalog 4 Lini Bisnis & Portofolio Proyek** (filter per sektor: Kopi Bahan Baku/Jadi, Barang & Jasa, Event, Rental; detail spesifikasi/harga estimasi & galeri proyek) | Pengunjung bisa memfilter & mencari item per sektor; data tampil sinkron dengan sheet `Katalog` & `Portofolio` |
| 3 | Publik | **Form Permintaan Penawaran (RFQ) / Order Kopi / Booking Rental** (pilihan sektor, detail kebutuhan/jumlah/tanggal, simpan otomatis ke Sheets + opsi lanjut ke WhatsApp) | Pengajuan tersimpan di sheet `Permintaan` dengan nomor tiket unik (mis. `RFQ-2026-0001`), notifikasi terkirim ke Admin |
| 4 | Admin | **Sistem Login Ganda Aman** (Utama: tombol Google Sign-In untuk email Admin terdaftar; Darurat: form Username/Password tersembunyi via pemicu rahasia) | Hanya email Google di allowlist atau kredensial darurat valid yang mendapat token sesi HMAC; percobaan gagal dibatasi (rate limit/lockout) |
| 5 | Admin | **Dashboard Admin & CMS Konten** (edit profil/kontak/WA/alamat/logo placeholder, CRUD Katalog 4 lini bisnis, CRUD Portofolio & upload/tautan foto) | Perubahan dari dashboard langsung memperbarui tampilan situs publik tanpa edit kode |
| 6 | Admin | **Manajemen Permintaan (CRM Ringan) & Pencatatan Transaksi** (ubah status `Baru → Diproses → Penawaran Dikirim → Deal/Selesai → Batal`, konversi permintaan ke catatan transaksi/omzet + ringkasan KPI dashboard) | Status permintaan terupdate real-time di sheet `Permintaan`; transaksi tercatat di sheet `Transaksi` dan tampil di ringkasan omzet per sektor |
| 7 | Admin | **Cetak PDF Surat Penawaran & Invoice Resmi (ber-QR Verifikasi)** + **Notifikasi Email/WA** (generate PDF siap kirim ke klien swasta/pemerintah lengkap kop PT AGM & QR keaslian HMAC; notifikasi email otomatis via `MailApp` & link/webhook WA) | Admin bisa mengunduh/mencetak PDF Penawaran/Invoice dari data transaksi/permintaan dalam < 5 detik; QR dapat diverifikasi publik; email notifikasi tercatat di log |

## Alur Utama
1. **Alur Klien / Pengunjung:** Membuka website PT AGM → membaca profil & 4 lini bisnis → menelusuri katalog (Kopi / Rental / Event / Pengadaan) → mengisi Form RFQ/Order/Booking → mendapat nomor tiket & opsi chat WhatsApp langsung.
2. **Alur Admin Login:** Membuka halaman `/admin` (atau route admin) → klik **Masuk dengan Google** (utama) *atau* membuka pemicu tersembunyi untuk **Login Darurat Username/Password** → backend GAS memverifikasi & menerbitkan token sesi HMAC.
3. **Alur Operasional Bisnis:** Admin melihat permintaan baru di Dashboard → memperbarui status menjadi `Penawaran Dikirim` → mencetak **PDF Surat Penawaran** ber-QR untuk dikirim ke klien (swasta/pemerintah) → saat deal, mencatat ke **Transaksi** & mencetak **PDF Invoice**.
4. **Alur Update Konten:** Admin mengubah kontak/alamat/logo/katalog/portofolio di CMS → tersimpan di Google Sheets & cache server di-invalidate → situs publik langsung menampilkan data terbaru.

## Data (Google Sheets)
| Sheet | Kolom Kunci | Perkiraan Baris/Bulan | Sensitif? |
|---|---|---|---|
| `Pengaturan` | `kunci, nilai, kategori, updatedAt` (nama, tagline, profil, WA, email, alamat, legalitas, logoUrl) | ~30 baris (master) | Tidak |
| `Katalog` | `id, sektor, subkategori, nama, ringkasan, spesifikasi, satuan, hargaMulai, gambarUrl, unggulan, aktif, urutan, updatedAt` | ~10–30 update/bln | Tidak |
| `Portofolio` | `id, sektor, judul, klien, tahun, lokasi, ringkasan, gambarUrl, aktif, urutan` | ~5–15/bln | Tidak |
| `Permintaan` | `id, kodeTiket, tanggal, sektor, namaPemohon, instansi, jenisKlien, telepon, email, itemTerkait, detailKebutuhan, estimasiNilai, status, catatanAdmin, updatedAt` | ~50–300/bln | **Ya** (kontak klien) |
| `Transaksi` | `id, kodeDokumen, jenisDokumen, permintaanId, tanggal, sektor, namaKlien, instansi, itemsJson, subtotal, pajakPpn, total, statusBayar, hashQr, dibuatOleh, updatedAt` | ~30–150/bln | **Ya** (nilai kontrak/klien) |
| `AuditLog` | `id, waktu, aktor, aksi, target, ringkasan` | ~200–500/bln | **Ya** (log internal) |

*(Kredensial sensitif seperti allowlist email Admin, hash+salt password darurat, `SESSION_SECRET`, `QR_HMAC_SECRET`, dan token WA/API **tidak pernah** disimpan di Google Sheets, melainkan wajib di **Script Properties**).*

## Kebutuhan Non-Fungsional
- **Perangkat Utama:** HP Android (klien & admin di lapangan) serta Laptop/Desktop (instansi pemerintah, korporasi, admin cetak PDF).
- **Performa & UX:** Tampilan publik terbuka instan (< 2 detik) dengan strategi SWR / cache sisi klien + `CacheService` di backend GAS agar katalog & profil tetap cepat meski ada cold-start GAS.
- **Privasi & Keamanan:** Endpoint publik hanya mengembalikan data `Pengaturan` publik, `Katalog` aktif, `Portofolio` aktif, serta verifikasi QR terbatas (tanpa membocorkan kontak klien/omzet). Seluruh endpoint Admin wajib verifikasi token sesi HMAC di server + proteksi formula injection & XSS.
- **Ketersediaan & Hosting ($0):** Frontend statis di GitHub Pages atau Cloudflare Pages (siap custom domain, bebas iframe Google, ramah SEO); Backend Google Apps Script Web App (Pure JSON REST API).

## Catatan Kecocokan Platform
- **Hybrid Stack $0 (Frontend Statis + GAS Pure REST API + Sheets)** sangat cocok untuk volume data ratusan hingga ribuan baris/bulan tanpa biaya server.
- **CORS di GAS:** Permintaan `POST` dari frontend statis menggunakan `Content-Type: text/plain;charset=utf-8` (JSON string di body) agar bebas preflight CORS pada redirect `script.google.com`.
- **Konkurensi Tulis:** Penulisan nomor tiket/dokumen (`Permintaan`, `Transaksi`) dilindungi `LockService` singkat + idempotency key agar tidak ada nomor ganda.
- **Batas Kuota:** `MailApp` (batas harian akun Gmail ~100/hari; Workspace ~1.500/hari) dipantau & dicatat; jika nanti volume trafik publik > 1.000 kunjungan/hari atau data > 50.000 baris, arsitektur REST ini siap di-upgrade ke Cloudflare Worker/Supabase tanpa rombak total frontend.
- **Upload Gambar:** Gambar katalog/portofolio pada V1 mendukung input URL gambar atau kompresi sisi klien (WebP/JPEG < 200KB) yang disimpan ke folder Google Drive khusus via GAS.

## Asumsi
- Data kontak, alamat, legalitas (NIB/NPWP), logo, dan foto produk/proyek menggunakan **placeholder profesional** di awal, dan seluruhnya dapat diubah mandiri oleh Admin di Dashboard.
- Notifikasi WA pada V1 menggunakan skema **WhatsApp Click-to-Chat (`wa.me`)** otomatis yang siap pakai $0 tanpa langganan gateway, plus **Notifikasi Email otomatis** (`MailApp`), serta disiapkan slot konfigurasi opsional jika suatu saat PT AGM menghubungkan gateway WA (misal Fonnte/MoonWA).
- Cetak **PDF Surat Penawaran & Invoice** digenerate langsung di browser (client-side `jsPDF` / print-ready layout A4) agar instan tanpa membebani batas eksekusi 6 menit GAS, dilengkapi **QR Verifikasi HMAC** yang di-sign oleh server GAS.
- Bahasa antarmuka utama adalah **Bahasa Indonesia formal-profesional** (ramah korporasi & instansi pemerintah).

## Di Luar Cakupan (Versi 1)
- Pembayaran online otomatis via Payment Gateway (Midtrans/Xendit) — pembayaran masih via transfer/PO/kontrak B2B/B2G yang dikonfirmasi manual oleh Admin.
- Akuntansi pembukuan lengkap (jurnal umum, neraca, laporan pajak e-Faktur).
- Multi-peran Staff/Sales/Gudang dengan hak akses terpisah (V1 fokus 1 peran **Admin**; struktur disiapkan agar mudah ditambah di V2).
- Aplikasi mobile native (Android APK / iOS).

## Kriteria Berhasil
1. Website publik PT AGM memuat profil resmi 4 lini bisnis, katalog, dan portofolio dengan tampilan setara korporasi profesional di HP maupun Desktop tanpa iframe Google.
2. Calon klien (swasta/pemerintah/pembeli kopi) dapat mengirim permintaan penawaran/order dalam < 1 menit dan langsung tercatat di Google Sheets.
3. Admin dapat login lewat Akun Google (utama) maupun Login Darurat tersembunyi, mengubah data perusahaan/katalog tanpa menyentuh kode, dan menerbitkan PDF Surat Penawaran/Invoice ber-QR valid dalam < 10 detik.
4. Seluruh endpoint terlindungi (tidak ada kebocoran data klien/omzet ke publik dan tidak ada secret hardcoded di kode/Sheets).
