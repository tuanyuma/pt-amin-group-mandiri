# PT. Amin Group Mandiri (PT AGM) — Company Profile & Business System

Website Company Profile publik multi-sektor sekaligus Admin Business Console internal untuk **PT. Amin Group Mandiri (PT AGM)** — dibangun dengan arsitektur **Hybrid Stack $0 (Combo 1)**:

- **Frontend (`frontend/`):** HTML5 / CSS / JS statis bebas iframe Google (GitHub Pages), terdiri dari:
  - `index.html` — Company Profile 4 Pilar Bisnis (Supplier Kopi Arabika & Robusta Bahan Baku & Jadi, Penjualan Barang & Jasa Swasta/Pemerintah, Event Profesional, Rental Peralatan Khusus & Kendaraan), Katalog Interaktif, Portofolio, dan Form RFQ + WhatsApp.
  - `admin.html` — Dual Login (Akun Google utama + Login Darurat tersembunyi) & Admin Business Console (Dashboard KPI, CRM RFQ, Transaksi + Cetak PDF A4 ber-QR HMAC, CRUD Katalog/Portofolio, CMS Profil, Audit Log).
  - `verify.html` — Halaman publik verifikasi keaslian dokumen PDF Penawaran (`PNW-...`) & Invoice (`INV-...`) via QR HMAC.
- **Backend (`backend/`):** Google Apps Script Pure REST API (`ContentService`) + Database Google Sheets (6 sheet).
- **Tests (`tests/`):** Unit & contract test lokal berbasis Node.js (`node --test tests/*.test.mjs`).

## Menjalankan Tes Lokal
```bash
node --test tests/*.test.mjs
```

## Panduan Konfigurasi & Rilis
Lihat [DEPLOY-GUIDE.md](DEPLOY-GUIDE.md) untuk langkah konfigurasi `Script Properties`, Google OAuth Client ID, dan rollback.
