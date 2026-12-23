# Panduan Deploy & Rilis — PT. Amin Group Mandiri (PT AGM)

**Topologi:** Hybrid Stack $0 (Combo 1) — Backend Google Apps Script Pure REST API (`backend/`) + Google Sheets (6 sheet) + Frontend Statis (`frontend/`) di GitHub Pages atau Cloudflare Pages.

---

## Pre-Deploy Gate Checklist
- [x] Unit & contract test lolos (`node --test`: **22/22 PASS**)
- [x] Static audit backend lolos (`audit-gs.mjs --strict`: **0 P1, 0 P2**)
- [x] Static audit frontend lolos (`audit-html.mjs --strict`: **0 P1, 0 P2**)
- [x] Secret scan lolos (nol secret literal di kode, HTML, atau `config.js`)
- [x] `.gitignore` & `backend/.claspignore` siap (file rahasia & tes tidak ter-upload)
- [ ] Target Spreadsheet & Script Properties dikonfigurasi
- [ ] Izin deploy eksplisit dari pemilik proyek

---

## Langkah 1 — Deploy Backend Google Apps Script (via `clasp`)
Jalankan dari folder `backend/` (setelah mendapat izin deploy):

1. Buat Google Spreadsheet + proyek Apps Script terikat (container-bound) **atau** proyek standalone:
   ```powershell
   cd backend
   clasp create --type sheets --title "PT AGM — Database & API" --rootDir .
   ```
2. Push seluruh file `.gs` + `appsscript.json`:
   ```powershell
   clasp status
   clasp push
   ```
3. Buka editor Apps Script untuk inisialisasi awal:
   ```powershell
   clasp open-script
   ```

---

## Langkah 2 — Inisialisasi Database & Script Properties (Wajib di Editor Apps Script)
1. Di editor Apps Script, jalankan fungsi **`setupProjectProperties`** (sekali) → otomatis membangkitkan `SESSION_SECRET` & `QR_HMAC_SECRET`.
2. Buka **Setelan Proyek (Project Settings) → Properti Skrip (Script Properties)** dan tambahkan properti berikut:
   | Nama Properti | Keterangan |
   |---|---|
   | `SPREADSHEET_ID` | ID Spreadsheet (dari URL `docs.google.com/spreadsheets/d/<ID>/edit`) |
   | `ADMIN_EMAILS` | Daftar email Google Admin resmi dipisah koma (mis. `admin@amingroupmandiri.co.id`) |
   | `GOOGLE_CLIENT_ID` | OAuth 2.0 Web Client ID dari Google Cloud Console (Langkah 3) |
   | `NOTIFY_EMAIL` | Email penerima notifikasi RFQ baru |
3. Untuk mengaktifkan **Login Darurat (tersembunyi)**, jalankan sekali fungsi sementara di editor Apps Script lalu hapus baris pemanggilannya:
   ```javascript
   // Jalankan sekali saja, lalu hapus kata sandi dari editor!
   setEmergencyCredentials('admin.agm', 'GantiDenganSandiKuatMin10Char!');
   ```
4. Jalankan fungsi **`setupDatabaseSheets`** (sekali) → otomatis membuat 6 sheet (`Pengaturan`, `Katalog`, `Portofolio`, `Permintaan`, `Transaksi`, `AuditLog`) + mengisi data profil resmi PT AGM, 12 katalog, dan 5 portofolio awal.
5. **VERIFIKASI KEAMANAN #5 (WAJIB):** Pastikan hak akses file Google Spreadsheet tetap **Privat / Dibatasi (Restricted)** — JANGAN dibagikan *"Siapa saja yang memiliki link"*.

---

## Langkah 3 — Deploy Web App GAS & Ambil URL `/exec`
Di terminal `backend/` (atau menu **Deploy → New deployment** di editor Apps Script):
```powershell
clasp version "v1.0.0 — Rilis Awal PT AGM"
clasp deploy -d "v1.0.0 — Produksi PT AGM"
```
Pastikan setelan Web App:
- **Execute as:** `Me` (`USER_DEPLOYING`)
- **Who has access:** `Anyone` (`ANYONE_ANONYMOUS`)
- Salin **Web App URL** (`https://script.google.com/macros/s/.../exec`).

**Cek cepat endpoint health:** Buka `<WEB_APP_URL>?action=health` di browser → harus mengembalikan `{"ok":true,"data":{"status":"ok",...}}`.

---

## Langkah 4 — Siapkan Google Client ID (untuk Login Utama Akun Google)
1. Buka **Google Cloud Console → APIs & Services → Credentials → Create Credentials → OAuth client ID → Web application**.
2. Pada **Authorized JavaScript origins**, masukkan **hanya** domain resmi frontend Anda (mis. `https://<username>.github.io` atau `https://amingroupmandiri.co.id`).
3. Salin **Client ID** (`...apps.googleusercontent.com`) ke:
   - `Script Properties` (`GOOGLE_CLIENT_ID`) di Apps Script, dan
   - `frontend/assets/config.js` (`GOOGLE_CLIENT_ID`).

---

## Langkah 5 — Hubungkan & Publish Frontend (`frontend/`) ke GitHub Pages / Cloudflare Pages ($0)
1. Isi `GAS_API_URL` dan `GOOGLE_CLIENT_ID` pada [frontend/assets/config.js](frontend/assets/config.js).
2. Publish folder `frontend/` ke **GitHub Pages** atau **Cloudflare Pages** (tinggal pilih repo & folder `frontend/` atau root branch `gh-pages` — tanpa langkah build!).

---

## Smoke Test Pasca-Deploy
1. Buka `index.html` → pastikan profil PT AGM, 12 katalog, & 5 portofolio tampil dari Google Sheets.
2. Kirim 1 percobaan Form RFQ → cek muncul nomor tiket `RFQ-...`, masuk sheet `Permintaan`, & email notifikasi masuk.
3. Buka `admin.html` → uji **Login Utama Akun Google** (dan pastikan email di luar `ADMIN_EMAILS` ditolak) + uji **Login Darurat tersembunyi** (klik 5× logo `A` / `Ctrl+Shift+E`).
4. Buat 1 Penawaran/Invoice → unduh **PDF A4 ber-QR** → pindai QR ke `verify.html` → pastikan status **"Dokumen Asli & Sah"**.

## Prosedur Rollback Cepat
- **Backend GAS:** Lihat versi sebelumnya dengan `clasp versions`, lalu arahkan ulang deployment produksi ke versi stabil terakhir: `clasp deploy -i <DEPLOYMENT_ID> -V <VERSION_LAMA>`.
- **Frontend:** Revert commit terakhir pada repo GitHub Pages / rollback deployment di dashboard Cloudflare Pages (< 1 menit).
- **Database:** Gunakan **Google Sheets → File → Version history** untuk memulihkan snapshot data sebelum perubahan.
