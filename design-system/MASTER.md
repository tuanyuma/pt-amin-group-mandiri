# design-system/MASTER.md — PT. Amin Group Mandiri (PT AGM)

> Sumber kebenaran lintas fase untuk seluruh antarmuka web **PT. Amin Group Mandiri (PT AGM)**.
> Jangan menimpa keputusan yang sudah disetujui tanpa izin pengguna.

## 1. Struktur Permukaan (Dual-Surface Architecture)
Proyek ini menggunakan **2 halaman mandiri** (Hybrid Stack $0) agar masing-masing permukaan mendapatkan performa dan karakter visual maksimal tanpa konflik CSS:
- `frontend/index.html` → **Company Profile Publik, Katalog 4 Sektor, Portofolio, Form RFQ/Order/Booking, & Verifikasi QR** (mengikuti sistem desain `Tegal Mentari`).
- `frontend/admin.html` → **Login Ganda Admin (Google Utama + Darurat Tersembunyi) & Business Console** (mengikuti sistem desain `LAJU Fleet`).
- `frontend/verify.html` *(atau view `#verifikasi` di publik)* → **Halaman Verifikasi Keaslian Dokumen PDF Penawaran/Invoice (QR HMAC)**.

## 2. Aturan Kualitas & Anti-AI-Slop (Wajib Lolos di Semua Permukaan)
- **Zero Residual Copy:** Tidak ada sisa kata/nama/aset dari `Tegal Mentari` atau `LAJU Fleet` (`sapi`, `ayam`, `Rina Kusuma`, `LAJU`, `data-ds-id`). Seluruh copy, ikon, dan gambar 100% milik **PT. Amin Group Mandiri**.
- **Zero Fake Claims:** Tidak mengarang testimoni/angka prestasi palsu yang menipu — angka statistik profil berasal dari sheet `Pengaturan` / data operasional aktual (atau placeholder netral yang jelas dapat diedit dari CMS Admin).
- **Zero Emoji Icons:** Seluruh ikon memakai SVG inline/sprite konsisten (`stroke-width: 1.5–2`, `stroke-linecap="round"`).
- **Zero `transition: all`:** Setiap transisi menyebut properti spesifik (`transform`, `opacity`, `border-color`, `background-color`).
- **Aksesibilitas (WCAG AA):** Kontras teks ≥ 4.5:1, `:focus-visible` jelas pada semua tombol/link/input/popover/switch, target sentuh ≥ `44×44px` di mobile, nol horizontal scroll pada lebar `375px`, serta `prefers-reduced-motion: reduce` mematikan seluruh animasi & shimmer.
- **Keamanan UI:**
  - Tidak ada kredensial, secret, atau logika otorisasi di sisi HTML/JS.
  - Seluruh data dari Google Sheets di-escape (`esc()`) sebelum dirender ke HTML.
  - Form Login Darurat (Username/Password) tidak ditampilkan sebagai tombol biasa di layar login — hanya muncul melalui pemicu tersembunyi.

## 3. Pustaka & Versi Terkunci (Pinned CDN + Fallback)
- **Landing Page (`index.html`):**
  - CSS murni custom variables (identik dengan struktur performa tinggi `Tegal Mentari`, zero framework bloat).
  - `gsap@3.13.0` (`gsap.min.js`, `ScrollTrigger.min.js`, `SplitText.min.js`) + `lenis@1.3.4` — dilindungi *motion gate* 2,5 detik sehingga bila CDN terblokir/lambat atau `prefers-reduced-motion` aktif, halaman tetap tampil utuh dan fungsional 100%.
- **Admin Console (`admin.html`):**
  - Tailwind CSS + token RGB CSS variables (identik dengan `LAJU Fleet`), tanpa Lenis.
  - `jspdf@2.5.2` + `qrcode@1.5.4` (atau generator QR SVG ringan) untuk cetak PDF Surat Penawaran & Invoice A4 instan di browser.
  - Google Identity Services (`https://accounts.google.com/gsi/client`) untuk tombol **Login Utama Akun Google**.

## 4. Konvensi Bahasa & Format Indonesia
- Bahasa antarmuka: **Bahasa Indonesia formal-profesional** (B2B & instansi pemerintah).
- Mata uang: `Rp 1.250.000` (`Intl.NumberFormat('id-ID')` + `font-variant-numeric: tabular-nums`).
- Tanggal: format lokal Indonesia (`22 Des 2026`, `Sen, 22 Des`).
- Nomor dokumen otomatis: `RFQ-YYYY-XXXX` (Permintaan), `PNW-YYYY-XXXX` (Penawaran), `INV-YYYY-XXXX` (Invoice).
