# Page Override — Admin Business Console PT AGM (`frontend/admin.html`)

**Basis Referensi:** `LAJU Fleet — Dashboard Logistik.html`  
**Design Dials:** `Variance 4 · Motion 3 · Density 8`  
**Mode Bawaan:** Gelap (`.dark`, `#050506` / `#19191C`) + Switch Mode Terang (`#F1F5F9` / `#FFFFFF`) di Panel Profil, disimpan di `localStorage` (`agm-admin-theme`).

## 1. Gerbang Login Ganda (Selaras Bahasa Visual `LAJU Fleet`)
Sebelum token sesi HMAC valid tersedia di `sessionStorage`, `admin.html` hanya merender layar login (tanpa memuat data sensitif):
- **Tampilan Utama (Terlihat):**
  - Kartu tengah `.card-lift` (`bg-surface border-line rounded-3xl`) dengan monogram `A` (`Cinzel` dalam kotak `.pillow`), judul **PT. Amin Group Mandiri — Admin Console**, dan **1 tombol Login Utama: "Masuk dengan Akun Google"** (Google Identity Services).
  - Keterangan singkat: *"Akses terbatas untuk email Admin PT AGM yang terdaftar."*
- **Login Darurat (Disembunyikan — Sesuai PRD):**
  - Tidak ada tautan/tombol "Login Darurat" yang mencolok di layar normal.
  - Pemicu tersembunyi untuk memunculkan form **Username & Password Darurat**:
    1. Klik **5× berturut-turut** pada logo monogram `A` dalam 3 detik, **atau**
    2. Pintasan keyboard `Ctrl + Shift + E`, **atau**
    3. Hash URL khusus `#darurat`.
  - Setelah dipicu, form Username + Password muncul halus di bawah tombol Google, lengkap dengan status loading, pesan error rate-limit/lockout, dan tombol tutup kembali.

## 2. Shell Konsol & Navigasi Sidebar (`230px` Desktop + Drawer/Bottom-Nav Mobile)
- **Identitas Sidebar:** Monogram `A` (`Cinzel`, `.pillow`) + `PT AGM` / `BUSINESS CONSOLE`.
- **7 Menu Utama (SPA View Switch, tanpa reload):**
  1. **Ringkasan** (`grid`) — Tampilan utama identik `LAJU Fleet`: Hero Control + 3 Hero Stats adaptif (`@container`), 2 baris KPI ber-`.wadah-ring` + `.seg` 20 blok + `.vb` scallop shimmer badges, Grafik Batang Pillow + Area Rata-Rata (7h/30h/12b), dan Donut SVG Komposisi 4 Sektor.
  2. **Permintaan & RFQ** (`inbox`, dengan badge `.vb` amber berisi jumlah status `Baru`) — Tabel + filter sektor/status + panel detail geser kanan untuk ubah status (`Baru → Diproses → Penawaran Dikirim → Deal/Selesai → Batal`), tombol cepat **Buat Penawaran/Invoice** & **Hubungi via WhatsApp**.
  3. **Transaksi & Dokumen PDF** (`file-check`) — Daftar transaksi/omzet, form buat/edit Penawaran (`PNW-...`) atau Invoice (`INV-...`) multi-item dengan perhitungan subtotal + PPN opsional, tombol **Cetak / Unduh PDF A4 ber-QR Verifikasi HMAC**, dan ubah status bayar (`Draft / Terkirim / DP / Lunas / Batal`).
  4. **Katalog 4 Sektor** (`package`) — CRUD item katalog (Kopi Arabika/Robusta Bahan Baku & Jadi, Barang & Jasa, Event, Rental), filter per sektor, unggah foto terkompresi (WebP/JPEG <200KB ke Drive) atau URL gambar, toggle Unggulan/Aktif.
  5. **Portofolio Proyek** (`building`) — CRUD galeri proyek unggulan PT AGM yang tampil di seksi *Arched Plates* halaman publik.
  6. **Profil & Pengaturan** (`settings`) — CMS untuk mengedit seluruh data placeholder perusahaan (`Nama`, `Tagline`, `Profil Lengkap`, `WhatsApp`, `Email`, `Alamat`, `Legalitas/NIB`, `Logo URL`, `Teks Hero`, `Notifikasi Email Admin`).
  7. **Audit Log** (`database`) — Riwayat aktivitas admin (login, ubah katalog, terbitkan PDF, ubah status) secara read-only untuk transparansi.

## 3. Topbar `.ctl` & Komponen Khas `LAJU Fleet` yang Dipertahankan
- **Search Global `.search-field.ctl`:** Ikon `.pillow`, pintasan keyboard `/`, tombol hapus `×` — menyaring daftar aktif (Permintaan / Transaksi / Katalog).
- **Segmented Control Bar (`.ctl`):**
  - Popover Sumber Data (`LIVE` badge merah `.live-tex` + opsi filter sektor cepat: Semua Sektor / Kopi / Barang & Jasa / Event / Rental),
  - Tombol Notifikasi (menampilkan daftar singkat RFQ status `Baru`),
  - Panel Profil Admin (Nama & email akun Google / badge `Mode Darurat`, Switch **Mode Gelap**, tautan **Buka Website Publik ↗**, tombol **Keluar** yang menghapus sesi).
- **Hero Control Banner (`.hero-pillow`):**
  - Judul `PT AGM Business Control` + badge `Semua Sistem Aktif` (`.vb` hijau),
  - 3 kartu statistik putih (`.hero-stat` + `@container hstats`): **Permintaan Baru**, **Transaksi Aktif**, **Rasio Closing**.
- **Responsif Mobile (`<1024px`):**
  - Sidebar menjadi slide-over drawer + bottom navigation ringkas ber-`env(safe-area-inset-bottom)`.
  - Tabel >4 kolom otomatis berubah menjadi daftar kartu rapi di layar `<640px`.
