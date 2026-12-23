# TASKS.md — Rencana Build Bertahap PT. Amin Group Mandiri (PT AGM)

Setiap tugas dikerjakan **1 tugas per putaran** dengan verifikasi nyata (`node --test`, `node --check`, `audit-html.mjs --strict`, atau `audit-gs.mjs --strict`) sebelum lanjut ke tugas berikutnya.

| # | Tugas | File Utama | Kriteria Selesai & Bukti Uji |
|---|---|---|---|
| **1** | **Pondasi Backend, Manifest, & Repository Sheets** | `backend/appsscript.json`, `backend/Config.gs`, `backend/SheetsRepo.gs`, `backend/Setup.gs`, `tests/sheets-repo.test.mjs` | Manifest minimal scopes valid; auto-setup 6 sheet + data awal placeholder PT AGM siap; header mapping, `LockService`, optimistic version, & proteksi formula injection lolos `node --test`. |
| **2** | **Autentikasi Ganda Aman (Google + Darurat) & Audit Log** | `backend/AuthService.gs`, `backend/AuditService.gs`, `tests/auth-service.test.mjs` | Verifikasi Google ID Token + allowlist email, Login Darurat hash+salt+lockout (5×/15m), token sesi HMAC-SHA256 stateless, & audit log lolos unit test skenario sukses/gagal/kadaluarsa/lockout. |
| **3** | **REST Router, Layanan Publik/Admin, QR HMAC & Notifikasi** | `backend/Code.gs`, `backend/PublicService.gs`, `backend/AdminService.gs`, `backend/NotificationService.gs`, `tests/api-contract.test.mjs` | Seluruh endpoint `public.*` & `admin.*` berjalan via envelope `{ok,data,error,meta}`, `CacheService` terinvalidasi saat mutasi, `reqId` idempoten, QR HMAC terverifikasi, `MailApp` cek kuota; lolos `node --test`. |
| **4** | **Klien API Frontend CORS-Safe & Konfigurasi** | `frontend/assets/config.js`, `frontend/assets/gas-client.js`, `tests/gas-client.test.mjs` | Client `fetch()` memakai `text/plain` + `redirect: 'follow'`, retry & timeout, SWR `localStorage` cache, dan manajemen `_token` sesi; lolos unit test Node. |
| **5** | **Frontend Publik Produksi (`index.html` & `verify.html`)** | `frontend/index.html`, `frontend/verify.html` | Mengintegrasikan desain `PT-AGM-Landing-Preview.html` (termasuk Cara A Pinned Accordion `01→04`) ke live GAS API (`Pengaturan`, `Katalog`, `Portofolio`, `Permintaan` + WA) + halaman Verifikasi QR publik; lolos `audit-html.mjs --strict` (0 P1, 0 P2). |
| **6** | **Frontend Admin Console Produksi (`admin.html`)** | `frontend/admin.html` | Mengintegrasikan desain `PT-AGM-Admin-Preview.html` ke live GAS API: Google GSI Sign-In utama + Login Darurat tersembunyi, Dashboard KPI & Grafik live, CRM RFQ, Transaksi + **Cetak PDF A4 `jsPDF` ber-QR HMAC**, CRUD Katalog & Portofolio, CMS Profil, & Audit Log; lolos `audit-html.mjs --strict` (0 P1, 0 P2). |

---

## Setelah Tugas 6 Selesai
- **Fase 5 — Security Audit:** `audit-gs.mjs --strict`, Coverage Ledger, Adversarial Disproof Pass, & Reliability review (`LockService`, idempotency, rate limit).
- **Fase 6 — Performa & Tes:** Uji alur end-to-end, profil batching/cache, dan verifikasi kuota.
- **Fase 7 — Deploy:** Setup Google Sheets + Script Properties + `clasp` deploy backend + publish `frontend/` ke GitHub/Cloudflare Pages (dengan izin eksplisit pengguna).
