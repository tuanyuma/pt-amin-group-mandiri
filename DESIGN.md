# DESIGN.md — PT. Amin Group Mandiri (PT AGM)

Sistem desain ini menggabungkan dua arah visual pilihan pengguna menjadi satu pengalaman **Hybrid Stack $0** (Frontend Statis + Google Apps Script REST API + Google Sheets) yang kohesif, cepat, aksesibel, dan siap produksi:

1. **Halaman Publik (Company Profile & Katalog):** Mengadopsi arsitektur visual, ritme storytelling, sistem komponen taktil, dan koreografi animasi dari referensi `Tegal Mentari` — diadaptasi penuh ke identitas korporasi multi-sektor **PT. Amin Group Mandiri**.
2. **Panel Admin (Business Console & Login Ganda):** Mengadopsi bahasa visual *dark-first executive console*, tekstur *pillowy glossy*, container-query hero stats, kartu KPI ber-ring, grafik batang pillow + donut, serta kontrol `.ctl` dari referensi `LAJU Fleet` — diadaptasi penuh ke operasional bisnis PT AGM.

---

## 5-Line Direction Brief

### A. Permukaan Publik — Company Profile PT AGM (Basis: `Tegal Mentari`)
1. **Product:** Situs profil perusahaan dan katalog permintaan penawaran (RFQ/Order/Booking) multi-sektor untuk calon klien swasta, instansi pemerintah, dan pembeli kopi PT. Amin Group Mandiri.
2. **Character:** Hangat, berwibawa, taktil, dan mudah dipindai tanpa terasa kaku.
3. **World:** Buku profil korporasi cetak tebal di atas kertas krem hangat, berpadu aroma sangrai kopi nusantara dan map berkas proyek warna-warni.
4. **Moments:** Kolase 5 kolom hero yang meluas (*scroll flood*) menjadi pernyataan visi korporasi, serta 4 *sticky stacking folders* untuk 4 pilar bisnis PT AGM.
5. **Signature:** Tombol pil ber-arsir diagonal dengan cakram ikon kuning + titik kuning yang meluas (*hover flood*), serta *sticky folder tabs* berlengkung konkaf untuk membedah setiap sektor.

### B. Permukaan Admin — PT AGM Business Console (Basis: `LAJU Fleet`)
1. **Product:** Konsol operasional internal bagi Admin PT AGM untuk mengelola CMS profil, katalog 4 sektor, portofolio, pipeline RFQ, transaksi omzet, serta menerbitkan PDF Penawaran & Invoice ber-QR.
2. **Character:** Gelap presisi, kontras tinggi, padat data namun terstruktur.
3. **World:** Meja kendali operasi (*fleet & command console*) dengan panel grafit bertingkat dan indikator status langsung (`LIVE`).
4. **Moments:** Banner kendali *hero-pillow* dengan 3 kartu statistik adaptif (`@container`), plus grafik batang *pillow* interaktif + donat komposisi 4 sektor.
5. **Signature:** Gradien *pillowy* biru vertikal dengan kilau tepi atas (`::after`), wadah ikon ber-3 cincin konsentris (`.wadah-ring`), *segmented progress bar* 20 blok, dan *scallop verified badge* ber-shimmer (`.vb`).

---

## 3 Design Dials (Skala 1–10)

| Permukaan | Variance | Motion | Density | Catatan |
|---|---:|---:|---:|---|
| **Publik (Landing & Katalog)** | **8** | **7** | **3** | Lega, editorial, *scroll storytelling* GSAP + Lenis (otomatis statis jika `prefers-reduced-motion` atau CDN gagal) |
| **Admin (Business Console)** | **4** | **3** | **8** | Padat operasional, transisi 150ms saja, angka `tabular-nums`, tanpa smooth scroll Lenis |

---

## Token Warna & Tipografi

### 1. Permukaan Publik (`index.html` — Terang Bawaan + Mode Gelap via View Transitions)
- **Font:** Display `Bricolage Grotesque` (500–800, tracking `-0.04em` s.d. `-0.06em`) · Body `Plus Jakarta Sans` / `Google Sans` (17px, line-height `1.55`).
- **Terang (`:root`):** `--bg: #fff7e8`, `--surface: #fffdf8`, `--soft: #f7ecd6`, `--ink: #1c1a14`, `--muted: #5a5548`, `--line: rgba(28,26,20,.14)`, `--panel: #1d4a37`, `--on-panel: #fdf6e6`, `--panel-muted: #c2d8c9`.
- **Gelap (`[data-theme="dark"]`):** `--bg: #12150f`, `--surface: #1b2017`, `--soft: #1c2219`, `--ink: #f7f1e3`, `--muted: #bcb6a6`, `--line: rgba(247,241,227,.15)`, `--panel: #21452f`.
- **Mapping Warna 4 Pilar Bisnis PT AGM:**
  - **Supplier Kopi Arabika & Robusta:** `--kuning` (`#ffcb3d`) & aksen hangat `--tomat` (`#ff6b3d`)
  - **Penjualan Barang & Jasa (Swasta & Pemerintah):** `--langit` (`#86cdf5`)
  - **Penyelenggaraan Event Profesional:** `--daun` (`#82d46c`)
  - **Rental Peralatan Khusus & Kendaraan:** `--tomat` (`#ff6b3d`) / `--ungu` (`#c4a8ff`)

### 2. Permukaan Admin (`admin.html` — Gelap Bawaan + Mode Terang)
- **Font:** UI & Data `Manrope` (400–800, `font-feature-settings: "tnum"`) · Monogram Logo `Cinzel` (700).
- **Gelap (`.dark` — Default):** `--bg: 5 5 6`, `--surface: 25 25 28`, `--surface-2: 38 38 43`, `--line: 40 40 45`, `--line-soft: 33 33 37`, `--fg: 228 228 231`, `--fg-strong: 250 250 250`, `--fg-muted: 212 212 216`, `--fg-soft: 170 170 178`, `--fg-subtle: 138 138 147`, `--fg-faint: 104 104 112`, `--tint: 12 12 14`, `--line-strong: 63 63 70`, `--track: 38 38 43`, Sidebar `#0A0A0B`.
- **Terang (`:root`):** `--bg: 241 245 249`, `--surface: 255 255 255`, `--surface-2: 241 245 249`, `--line: 226 232 240`, `--fg: 30 41 59`, `--fg-strong: 15 23 42`, `--line-strong: 203 213 225`.
- **Aksen Pillowy:** Biru `#7695FF → #4468F5` (Hero Dark `#3A57D8 → #1F318F`), Hijau `#6EE7A8 → #22B866`, Status Live/Danger `#FB7185 → #E11D48`, Amber `#FCD34D → #D97706`.

---

## 4 State Data Wajib (Publik & Admin)
1. **Loading:** Skeleton shimmer proporsional pada katalog/KPI/tabel; hero publik langsung tampil dari konten bawaan/cache SWR (*instant paint*) lalu sinkron diam-diam dengan GAS API.
2. **Empty:** Ilustrasi SVG empty-state ber-folder (`.empty-art`) pada katalog publik + tombol `Reset filter`; pada admin tampil pesan spesifik + 1 tombol aksi primer (`+ Tambah ...`).
3. **Error:** Banner inline tenang berbahasa Indonesia natural dengan tombol `Coba Lagi` (tidak pernah menampilkan raw stack trace atau `"Error 500"`).
4. **Success:** Toast konfirmasi non-blocking + nomor tiket RFQ / tautan WhatsApp / tombol unduh PDF Penawaran & Invoice.

---

## Detail Lengkap Per Permukaan
- Sumber kebenaran token & aturan global: `design-system/MASTER.md`
- Peta 11 seksi Landing Page PT AGM: `design-system/pages/landing.md`
- Peta konsol & login ganda Admin PT AGM: `design-system/pages/admin.md`
