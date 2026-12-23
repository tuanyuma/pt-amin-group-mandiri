# ARCHITECTURE.md — PT. Amin Group Mandiri (PT AGM)

## 1. Topologi 3-Lapis Terpilih (Hybrid Stack $0 — Combo 1)

| Lapisan | Teknologi | Tanggung Jawab | Biaya |
|---|---|---|---|
| **Frontend (Publik & Admin)** | HTML5 / CSS / JS Statis di **GitHub Pages** atau **Cloudflare Pages** (`frontend/`) | Company Profile 4 sektor (basis `Tegal Mentari`), Admin Business Console + Dual Login (basis `LAJU Fleet`), Verifikasi QR publik, cetak PDF A4 sisi klien (`jsPDF`). Bebas iframe Google, siap custom domain & SEO. | $0 |
| **Backend (API & Keamanan)** | **Google Apps Script Pure REST API** (`doGet` / `doPost` via `ContentService`, folder `backend/`) | Validasi input, autentikasi ganda (Google ID Token & Login Darurat), verifikasi sesi HMAC-SHA256, otorisasi admin, `CacheService`, `LockService`, penomoran tiket/dokumen, tanda tangan QR HMAC, dan notifikasi email `MailApp`. | $0 |
| **Database & Storage** | **Google Sheets** (6 sheet) + **Google Drive** (opsional folder aset gambar) | Sumber data utama untuk CMS Profil, Katalog 4 Sektor, Portofolio, Permintaan RFQ, Transaksi, dan Audit Log. | $0 |

### Alasan Memilih Combo 1
- Memenuhi kebutuhan **Company Profile publik yang ramah SEO & siap domain kustom** tanpa iframe `script.google.com`.
- Biaya operasional tetap **Rp 0**, seluruh data langsung bisa dilihat/cadangkan di Google Sheets.
- Kontrak API terpisah lewat adapter `SheetsRepo.gs` sehingga jika suatu hari trafik melampaui ~1.000 kunjungan/hari atau >50.000 baris, mudah naik kelas ke **Combo 2 (Supabase)** atau **Combo 4 (Cloudflare Worker + KV)** tanpa merombak frontend.

---

## 2. Peta Alur Request & Batas Kepercayaan

```text
[Browser Pengunjung Publik]                [Browser Admin PT AGM]
   frontend/index.html                        frontend/admin.html
   frontend/verify.html                       (Google GSI + Darurat Tersembunyi)
         │                                           │
         │ GET ?action=public.*                      │ POST (Content-Type: text/plain)
         │ POST action=public.rfq.create             │ body: { action, payload, _token }
         └──────────────────────┬────────────────────┘
                                ▼
              [GAS Pure REST API: backend/Code.gs]
              Execute as: Me | Access: Anyone
                ├── Verify HMAC Session (_token) pada semua action admin.*
                ├── Validate & Sanitize Input (anti formula-injection)
                ├── CacheService (cache versi untuk public.bootstrap)
                ├── LockService singkat (nomor tiket/dokumen & mutasi)
                └── MailApp (notifikasi RFQ baru ke email Admin)
                                │
                                ▼
         [Google Sheets: 6 Sheet] + [Script Properties: Semua Rahasia]
```

### Aturan Non-Negotiable Hybrid GAS
1. **CORS-Safe POST:** Semua `POST` dari frontend memakai `Content-Type: text/plain;charset=utf-8` dengan body `JSON.stringify({ action, payload, _token, reqId })` dan `redirect: 'follow'` agar tidak memicu preflight `OPTIONS`.
2. **Envelope Respons Seragam:** `{ ok: boolean, data: any, error: { code, message } | null, meta: { requestId, version } }`.
3. **SWR + Cache Berlapis:** `index.html` merender seketika dari `localStorage` cache (`agm_swr_bootstrap`) sambil mengambil data segar dari `GET ?action=public.bootstrap` yang di-cache di `CacheService` GAS (TTL 180 detik, auto-invalidasi saat Admin menyimpan CMS/Katalog/Portofolio).

---

## 3. Model Data (Google Sheets — 6 Sheet)

Seluruh akses baca/tulis melalui `backend/SheetsRepo.gs` berbasis **nama header** (bukan indeks kolom mentah) dengan **Stable ID** dan sanitasi anti-formula-injection (`'`, `=`, `+`, `-`, `@` di awal sel string).

| Sheet | Header Kanonik | Kunci Unik | Sensitif? | Catatan |
|---|---|---|---|---|
| `Pengaturan` | `kunci, nilai, kategori, updatedAt, updatedBy` | `kunci` | Tidak | Menyimpan teks profil PT AGM, tagline, WA, email publik, alamat, legalitas, logoUrl |
| `Katalog` | `id, sektor, subkategori, nama, ringkasan, spesifikasi, satuan, hargaLabel, gambarUrl, tagsJson, unggulan, aktif, urutan, version, updatedAt` | `id` (`CAT-...`) | Tidak | `sektor` ∈ `kopi \| pengadaan \| event \| rental`; `version` untuk optimistic lock |
| `Portofolio` | `id, sektor, judul, klien, tahun, lokasi, ringkasan, gambarUrl, aktif, urutan, version, updatedAt` | `id` (`PRT-...`) | Tidak | Tampil pada seksi Arched Showcase Plates |
| `Permintaan` | `id, kodeTiket, reqId, tanggal, sektor, namaPemohon, instansi, jenisKlien, telepon, email, itemTerkait, detailKebutuhan, status, catatanAdmin, version, updatedAt` | `id`, `kodeTiket`, `reqId` | **Ya** | `reqId` mencegah duplikat submit; `kodeTiket` format `RFQ-YYYY-XXXX` di dalam `LockService` |
| `Transaksi` | `id, kodeDokumen, jenisDokumen, permintaanId, reqId, tanggal, sektor, namaKlien, instansi, itemsJson, subtotal, pajakPersen, pajakNominal, total, statusBayar, catatan, qrSig, dibuatOleh, version, updatedAt` | `id`, `kodeDokumen`, `reqId` | **Ya** | `kodeDokumen` format `PNW-YYYY-XXXX` atau `INV-YYYY-XXXX`; `qrSig` HMAC-SHA256 |
| `AuditLog` | `id, waktu, aktor, metodeAuth, aksi, target, ringkasan` | `id` | **Ya** | Append-only untuk transparansi login & mutasi admin |

---

## 4. Model Autentikasi Ganda, Otorisasi & Rahasia (Script Properties)

### A. Login Utama — Akun Google (Google Identity Services)
1. Frontend `admin.html` memuat tombol Google Sign-In (`accounts.google.com/gsi/client`) dengan `GOOGLE_CLIENT_ID` publik.
2. Browser mengirim `credential` (JWT ID Token) ke `POST action="auth.google"`.
3. Backend GAS memanggil `https://oauth2.googleapis.com/tokeninfo?id_token=...` via `UrlFetchApp` (server-side!), memverifikasi:
   - `aud === getProp_('GOOGLE_CLIENT_ID')`
   - `email_verified === 'true'`
   - `email.toLowerCase()` ada di dalam allowlist `ADMIN_EMAILS` (dipisah koma di Script Properties).
4. Jika lolos → backend menerbitkan **Token Sesi HMAC-SHA256 Stateless** (berisi `{ sub, name, role: 'admin', method: 'google', iat, exp }`, masa berlaku 8 jam).

### B. Login Darurat (Disembunyikan) — Username & Password
1. Tersembunyi di UI (hanya muncul via klik 5× monogram logo `A`, `Ctrl+Shift+E`, atau `#darurat`).
2. Browser mengirim `{ username, password }` ke `POST action="auth.emergency"`.
3. Backend mengecek rate-limit / lockout di `CacheService` (maks **5 percobaan gagal per 15 menit**).
4. Backend membandingkan `username` (constant-time) dengan `EMERGENCY_USERNAME` dan mencocokkan `SHA-256(EMERGENCY_SALT + ':' + password)` (berulang 1000 iterasi, constant-time) terhadap `EMERGENCY_PASS_HASH` di Script Properties.
5. Jika lolos → menerbitkan token sesi HMAC-SHA256 bertanda `method: 'emergency'` (masa berlaku 4 jam) + mencatat `LOGIN_EMERGENCY_OK` di `AuditLog`.

### C. Klasifikasi Script Properties (Zero Literal Secrets)
- **Kelas A (Rahasia Kritis):** `SESSION_SECRET`, `QR_HMAC_SECRET`, `EMERGENCY_PASS_HASH`, `EMERGENCY_SALT`, `ADMIN_EMAILS`, `EMERGENCY_USERNAME`.
- **Kelas B (Konfigurasi Sistem):** `SPREADSHEET_ID`, `GOOGLE_CLIENT_ID`, `NOTIFY_EMAIL`, `DRIVE_FOLDER_ID` (opsional).
- Semua rahasia dibuat otomatis/diset lewat fungsi `setupProjectProperties()` dari editor Apps Script; **tidak pernah** ditulis di kode, HTML, Git, Sheets, atau log.

### D. Identitas Eksekusi & OAuth Scopes (`appsscript.json`)
- **Web App Deployment:** `Execute as: Me` (pemilik proyek GAS), `Who has access: Anyone`.
- **OAuth Scopes Minimal:**
  - `https://www.googleapis.com/auth/spreadsheets`
  - `https://www.googleapis.com/auth/script.external_request` (untuk verifikasi token Google)
  - `https://www.googleapis.com/auth/script.send_mail` (untuk notifikasi email RFQ)

---

## 5. Kontrak Endpoint REST API

### Endpoint Publik (`GET` / `POST` tanpa `_token`)
- `GET ?action=health` — cek status server & versi schema.
- `GET ?action=public.bootstrap` — paket 1-call (cached): `pengaturan` publik, `katalog` aktif, `portofolio` aktif.
- `GET ?action=public.verify&code=INV-...&sig=...` — verifikasi QR keaslian dokumen PDF (hanya mengembalikan status valid, nomor dokumen, jenis, tanggal, nama instansi ringkas, total, dan status bayar — **tanpa** email/telepon/catatan internal).
- `POST action=public.rfq.create` — simpan permintaan RFQ/Order/Booking baru (`reqId` idempoten + honeypot anti-spam + rate-limit ringan) → return `{ kodeTiket, waUrl }`.
- `POST action=auth.google` — tukar Google ID Token dengan `_token` sesi HMAC.
- `POST action=auth.emergency` — tukar Username/Password darurat dengan `_token` sesi HMAC.

### Endpoint Admin (`POST` wajib `_token` HMAC valid + role `admin`)
- `POST action=admin.dashboard` — bootstrap 1-call Admin: KPI, daftar RFQ, transaksi, katalog, portofolio, CMS pengaturan, 50 audit log terbaru.
- `POST action=admin.rfq.updateStatus` — ubah status/catatan RFQ (optimistic `version`).
- `POST action=admin.transaksi.save` — buat/edit Penawaran (`PNW`) atau Invoice (`INV`) + otomatis menandatangani `qrSig` HMAC.
- `POST action=admin.katalog.save` / `admin.katalog.toggle` — tambah/edit/aktifkan item katalog + invalidate cache publik.
- `POST action=admin.portofolio.save` / `admin.portofolio.toggle` — kelola portofolio + invalidate cache publik.
- `POST action=admin.cms.save` — simpan pengaturan profil/kontak perusahaan + invalidate cache publik.
- `POST action=admin.auth.verify` — cek validitas sesi aktif saat muat ulang halaman.

---

## 6. Struktur Folder Proyek

```text
.
├── PRD.md
├── DESIGN.md
├── ARCHITECTURE.md
├── TASKS.md
├── design-system/
│   ├── MASTER.md
│   └── pages/
│       ├── landing.md
│       └── admin.md
├── backend/                     # Proyek Google Apps Script (siap clasp push)
│   ├── appsscript.json
│   ├── Config.gs                # Script Properties memoized, konstanta, util error & constantTimeEqual
│   ├── SheetsRepo.gs            # Header-based batch repository, LockService, formula-injection guard
│   ├── Setup.gs                 # Auto-setup 6 sheet + data awal placeholder + setupProjectProperties()
│   ├── AuthService.gs           # Google ID Token verify, Emergency login + lockout, HMAC session
│   ├── AuditService.gs          # Pencatatan AuditLog & redaksi data sensitif
│   ├── NotificationService.gs   # MailApp email notifikasi RFQ baru + pembangun URL WhatsApp
│   ├── PublicService.gs         # public.bootstrap (cached), public.rfq.create, public.verify (QR)
│   ├── AdminService.gs          # admin.dashboard, RFQ, Transaksi+QR, Katalog, Portofolio, CMS
│   └── Code.gs                  # Entry point doGet / doPost & action router tipis
├── frontend/                    # Static Frontend siap GitHub Pages / Cloudflare Pages ($0)
│   ├── index.html               # Company Profile & Katalog PT AGM (basis Tegal Mentari + live GAS)
│   ├── admin.html               # Dual Login & Admin Console PT AGM (basis LAJU Fleet + live GAS + jsPDF)
│   ├── verify.html              # Halaman publik verifikasi QR Dokumen Penawaran & Invoice
│   └── assets/
│       ├── config.js            # Konfigurasi GAS_API_URL & GOOGLE_CLIENT_ID (tanpa secret!)
│       └── gas-client.js        # CORS-safe fetch client (text/plain), retry, timeout, SWR cache
└── tests/                       # Unit test lokal berbasis Node.js (node --test)
    ├── sheets-repo.test.mjs
    ├── auth-service.test.mjs
    └── api-contract.test.mjs
```

---

## 7. Kuota, Konkurensi & Jalur Naik Kelas
- **Estimasi Pemakaian Harian:** ~100–300 pengunjung publik (`public.bootstrap` ter-cache `CacheService`, hanya ~10–20 baca Sheets/jam), ~5–30 RFQ/hari, ~5–20 mutasi Admin/hari → **< 5% batas harian GAS**.
- **Batas `MailApp`:** ~100 email/hari (Gmail gratis) atau ~1.500/hari (Workspace); cek `MailApp.getRemainingDailyQuota()` sebelum mengirim agar tidak melempar error ke pengunjung saat mengirim RFQ.
- **Kapan Naik Kelas:** Jika trafik publik > 1.000 kunjungan/hari → pasang **Cloudflare Worker + KV Cache** (Combo 4) di depan GAS; jika baris > 50.000 → migrasikan `SheetsRepo.gs` ke **Supabase** (Combo 2).
