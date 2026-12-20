# FINORA — Decision Log / ADR

## Tujuan dan ruang lingkup

Dokumen ini adalah **single source of truth** untuk status keputusan proyek FINORA. Dokumen lain tidak boleh menyatakan sesuatu sebagai keputusan final jika tidak tercatat sebagai **APPROVED** di sini.

Sumber keputusan tertinggi adalah keputusan eksplisit terbaru yang disetujui pengguna. Per 20 Desember 2026, sumber tersebut adalah **FINORA — Project Final Rules** (`../../CLAUDE.md`). Bila ADR ini bertentangan dengan Project Final Rules, Project Final Rules yang berlaku dan ADR wajib dikoreksi.

Konvensi status:

| Status | Arti |
|---|---|
| APPROVED | Keputusan final yang disetujui pengguna; dokumen lain wajib mengikuti |
| PROPOSED | Rekomendasi tim, belum disetujui |
| OPEN | Belum diputuskan; perlu keputusan pengguna |
| DEPRECATED | Tidak berlaku lagi; rujuk keputusan penggantinya |
| IMPLEMENTED | Keputusan APPROVED yang sudah terimplementasi dan terverifikasi di kode |

Belum ada keputusan berstatus IMPLEMENTED karena kode aplikasi belum ada.

---

## Bagian 1 — Keputusan APPROVED

### DEC-001 — Arsitektur modular dan daftar modul

- **Status:** APPROVED
- **Tanggal:** 17 Desember 2026; diperbarui 20 Desember 2026 (Project Final Rules §4)
- **Keputusan:** Modul domain FINORA: Authentication, Accounts, Transactions (dengan Categories sebagai sub-domain untuk MVP), Dashboard, Reports, Budgets, Goals, AI Assistant, Settings. Domain modules berdiri sendiri dan tidak menjadi submodule Dashboard. Authentication adalah modul tersendiri.
- **Konsekuensi:** Dashboard hanya menyajikan ringkasan dari domain lain. Dashboard dan Reports wajib memakai canonical business calculations yang sama. Kepemilikan modul untuk Transfer dan Ledger masih OPEN (DEC-023). Rujuk `../03-architecture/module-architecture.md`.

### DEC-002 — Target pengembangan MVP

- **Status:** APPROVED
- **Tanggal:** 17 Desember 2026
- **Keputusan:** Fokus pada MVP. Isi MVP ditetapkan di DEC-008.

### DEC-003 — Web first

- **Status:** APPROVED
- **Tanggal:** 17 Desember 2026; diperbarui 20 Desember 2026
- **Keputusan:** Web-first. Native mobile application ditunda hingga setelah MVP (Post-MVP, DEC-008).
- **Konsekuensi:** Web tetap responsif, tetapi mobile native bukan target MVP.

### DEC-004 — UI theme dan layout

- **Status:** APPROVED
- **Tanggal:** 17 Desember 2026
- **Keputusan:** Light dan dark mode, collapsible sidebar, modern design, comprehensive dashboard density.

### DEC-005 — Brand colors

- **Status:** APPROVED
- **Tanggal:** 17 Desember 2026; diperbarui 20 Desember 2026 (Project Final Rules §12)
- **Keputusan:** Primary brand `#2684FF`, primary action `#1769D2`, accent `#39D98A`. Tidak boleh diubah tanpa persetujuan pengguna.
- **Konsekuensi:** Kontras teks wajib memenuhi WCAG AA. Primary action memakai `#1769D2` karena `#2684FF` tidak memenuhi kontras teks normal di atas putih. Warna semantik, netral, dan grafik belum ditetapkan (DEC-020). Rujuk `../02-design/color-palette.md`.

### DEC-006 — AI Assistant ditunda

- **Status:** APPROVED
- **Tanggal:** 17 Desember 2026; diperbarui 20 Desember 2026
- **Keputusan:** AI Assistant berstatus Post-MVP dan tidak dibangun pada MVP.
- **Konsekuensi:** Modul tetap tercatat dalam arsitektur, tetapi tidak muncul di navigasi MVP dan tidak memiliki endpoint.

### DEC-007 — Technology stack

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §3)
- **Keputusan:** **Modular Monorepo — Two Applications**.
  - `apps/web`: Next.js frontend.
  - `apps/api`: NestJS backend REST API.
  - `packages/contracts`: shared API contracts.
  - `packages/shared`: reusable utilities yang benar-benar digunakan bersama.
  - Node.js 24, TypeScript, Prisma ORM 7, PostgreSQL, deployment ke VPS.
- **Aturan:** satu repository; satu PostgreSQL database; dua aplikasi dengan proses runtime terpisah; business logic hanya di NestJS; frontend tidak mengakses Prisma/PostgreSQL secara langsung; tanpa microservices untuk MVP; Redis bukan dependency wajib MVP; tidak menambah infrastruktur atau dependency tanpa kebutuhan nyata.
- **Belum ditetapkan:** versi PostgreSQL (DEC-031), tooling monorepo, package manager, dan test framework (DEC-036), penyedia email (DEC-034).

### DEC-008 — Ruang lingkup MVP

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §5)
- **Core MVP:** Authentication, Accounts, Categories, Transactions, Transfers, Dashboard.
- **Optional MVP:** Basic Reports; Minimal Settings termasuk theme preference.
- **Post-MVP:** Budgets, Goals, CSV Export, Recurring Transactions, CSV Import, AI Assistant, Native Mobile Application.
- **Konsekuensi:** Fitur Post-MVP tidak diimplementasikan pada MVP tanpa persetujuan pengguna. Tingkat "Deferred" pada dokumen lama digantikan oleh Post-MVP. Rujuk `../01-product/mvp-scope.md`.

### DEC-009 — Authentication dan session

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §6)
- **Keputusan:**
  - Email/password, email verification, password reset, logout, change password.
  - Argon2id password hashing.
  - Session-based authentication dengan secure cookies, CSRF protection, rate limiting sejak MVP.
  - Multiple sessions; satu session per perangkat; logout mencabut session perangkat saat ini; pengguna dapat melihat dan mencabut session lain.
  - Idle timeout 7 hari, absolute timeout 30 hari; aktivitas memperpanjang idle timeout tanpa melewati absolute timeout.
  - Password reset mencabut seluruh session aktif.
  - Session dan token yang kedaluwarsa boleh di-hard delete.
  - Social login dan MFA/2FA: Post-MVP.
- **Belum ditetapkan:** akses aplikasi sebelum email terverifikasi (DEC-035), penyedia email (DEC-034), mekanisme CSRF konkret dan penyimpanan rate limit tanpa Redis (detail implementasi, ditetapkan di Implementation Blueprint).

### DEC-010 — Transfer antar rekening

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Transfer)
- **Keputusan:** Transfer adalah Core MVP dan direpresentasikan sebagai entitas `transfers` tersendiri dengan ID unik. Satu transfer menghasilkan dua ledger entries yang mereferensikan transfer yang sama: debit pada rekening sumber, credit pada rekening tujuan. Kedua rekening harus milik user yang sama dan ber-currency sama. Transfer dan kedua ledger entries disimpan dalam satu database transaction. Idempotency key wajib untuk mencegah duplikasi akibat retry. Transfer reversal membalik kedua sisi secara atomik.
- **Konsekuensi:** Transfer tidak dihitung sebagai pemasukan maupun pengeluaran.

### DEC-011 — Saldo akun: Hybrid Stored Balance + Ledger

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Balance)
- **Keputusan:** Ledger adalah source of truth; `accounts.balance` adalah stored balance untuk pembacaan cepat. Ledger dan stored balance diperbarui atomik. Concurrency ditangani dengan locking atau atomic database updates. Rekonsiliasi harus dapat menghitung ulang balance dari ledger. Saldo tidak boleh negatif pada MVP; pengeluaran dan transfer ditolak bila saldo tidak mencukupi, dan validasinya aman terhadap transaksi bersamaan.
- **Belum ditetapkan:** representasi opening balance di ledger (DEC-026).

### DEC-012 — Reversal dan penghapusan

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Reversal, Deletion)
- **Keputusan:**
  - Financial transactions tidak dihapus langsung; pembatalan memakai reversal. Transaksi asli tetap disimpan.
  - Reversal mereferensikan transaksi asli, wajib menyimpan alasan, dan hanya boleh terjadi satu kali per transaksi (dicegah oleh database constraint).
  - Koreksi = reversal + transaksi pengganti.
  - Transfer reversal membalik kedua sisi secara atomik.
  - Accounts dan user-created categories memakai soft delete. Built-in categories tidak dihapus, hanya dapat disembunyikan.
  - Sessions dan expired tokens boleh di-hard delete.
- **Konsekuensi:** Tidak ada endpoint `DELETE` untuk transaksi maupun transfer. Audit trail terpisah tidak ditambahkan karena ledger dan reversal sudah mempertahankan histori finansial.
- **Belum ditetapkan:** field yang boleh diedit tanpa reversal (DEC-024), perlakuan reversal pada total periode (DEC-025), soft delete account dengan saldo bukan nol (DEC-032).

### DEC-013 — Currency

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Currency)
- **Keputusan:** IDR satu-satunya mata uang MVP. Schema siap multi-currency: relevant financial entities memiliki `currency_code` dengan default `IDR`. Mata uang tidak boleh dicampur dalam balance calculations. Currency conversion tidak tersedia pada MVP.
- **Belum ditetapkan:** tipe dan skala penyimpanan nilai uang (DEC-030).

### DEC-014 — Kategori hybrid

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §8)
- **Keputusan:** Built-in system categories + user-created categories. System categories tidak dihapus permanen dan dapat disembunyikan per pengguna. User-created categories memiliki ownership dan memakai soft delete. Backend memvalidasi ownership dan availability kategori. Kategori yang telah dipakai transaksi mempertahankan referential integrity.

### DEC-015 — Recurring transactions

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Keputusan:** Post-MVP.

### DEC-016 — Impor/ekspor CSV

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Keputusan:** CSV Export dan CSV Import keduanya Post-MVP.
- **Catatan:** Menggantikan usulan sebelumnya yang menempatkan ekspor CSV sebagai Optional MVP.

### DEC-017 — Progres Goals: Linked Account Progress

- **Status:** APPROVED (fitur Post-MVP)
- **Tanggal:** 20 Desember 2026 (Project Final Rules §9)
- **Keputusan:** Progres dihitung dari saldo account yang ditautkan dan berubah otomatis mengikuti saldo. Satu account hanya boleh ditautkan ke satu Goal aktif. Goal dan linked accounts ber-currency sama. Saldo yang sama tidak boleh dihitung berulang.
- **Konsekuensi:** Opsi `goals.current_amount` dan tabel `goal_contributions` DEPRECATED.

### DEC-018 — Konvensi API

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §11)
- **Keputusan:** REST, prefix `/api/v1`, JSON, cookie-based session authentication, validasi DTO NestJS dengan class-validator dan class-transformer, OpenAPI/Swagger sebagai API contract resmi, page-based pagination dengan stable ordering `createdAt DESC, id DESC`, format error RFC 9457 Problem Details dengan `code` internal yang stabil dan `errors` untuk validasi field. Request DTO dan Response DTO terpisah; database entity tidak diekspos.
- **Belum ditetapkan:** status HTTP validasi bisnis (DEC-027), casing JSON (DEC-028), urutan default daftar transaksi (DEC-029), idempotency untuk transaksi non-transfer (DEC-033).

### DEC-019 — Primary key

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §10)
- **Keputusan:** UUID v7 untuk primary key tabel utama, tipe native `uuid` PostgreSQL, foreign key bertipe sama. Strategi tidak dicampur tanpa alasan terdokumentasi.
- **Belum ditetapkan:** mekanisme generation (DEC-031).

### DEC-020 — Design tokens

- **Status:** APPROVED sebagian
- **Tanggal:** 20 Desember 2026 (Project Final Rules §12)
- **Keputusan:** Typography Inter; base spacing 4px; card radius 12px; input/button radius 8px; large container radius 16px; target aksesibilitas WCAG AA.
- **Masih OPEN:** skala tipografi, shadow, breakpoint, warna semantik (success/warning/danger/info), netral, dan warna grafik untuk kedua tema.

### DEC-021 — Konteks produk

- **Status:** APPROVED sebagian
- **Tanggal:** 20 Desember 2026 (Project Final Rules §1)
- **Keputusan:** Pengguna individu; pasar awal Indonesia; mata uang utama IDR.
- **Masih OPEN:** model bisnis dan metrik keberhasilan produk. Persona tetap hipotesis.

### DEC-022 — Kepemilikan satu pengguna

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Account Ownership)
- **Keputusan:** Setiap account dimiliki satu user dan user hanya dapat mengakses datanya sendiri. Multi-user / shared household tidak didukung.

---

## Bagian 2 — Keputusan OPEN

Entri berikut belum diputuskan. Dokumen lain wajib merujuk nomor DEC terkait dan tidak menetapkan jawabannya sendiri. Rekomendasi tim berstatus PROPOSED.

### DEC-023 — Kepemilikan modul Transfer dan Ledger

- **Status:** OPEN
- **Pertanyaan:** Modul mana yang memiliki `transfers` dan `ledger_entries`?
- **Rekomendasi (PROPOSED):** `ledger_entries` dan pembaruan `accounts.balance` dimiliki Accounts sebagai satu-satunya jalur perubahan saldo; Transactions dan Transfers memanggilnya di dalam database transaction yang sama. Transfers ditempatkan di domain Transactions.

### DEC-024 — Field transaksi yang dapat diedit tanpa reversal

- **Status:** OPEN
- **Pertanyaan:** Apakah ada field yang boleh diubah langsung?
- **Rekomendasi (PROPOSED):** Hanya field non-finansial (`note`, dan kemungkinan `category_id`). `amount`, `type`, `account_id`, `occurred_at`, dan `currency_code` hanya berubah melalui reversal + transaksi pengganti.

### DEC-025 — Perlakuan reversal pada total periode

- **Status:** OPEN
- **Pertanyaan:** Pada Dashboard/Reports, apakah transaksi yang direversal dikeluarkan dari total periode transaksi asli, atau reversal dihitung sebagai pergerakan pada periode saat reversal dibuat?
- **Dampak:** Canonical calculation untuk total pemasukan, pengeluaran, dan net cashflow.

### DEC-026 — Representasi opening balance

- **Status:** OPEN
- **Rekomendasi (PROPOSED):** Opening balance dicatat sebagai ledger entry jenis `opening` saat account dibuat, sehingga rekonsiliasi saldo murni dari ledger. Opening balance tidak dihitung sebagai pemasukan.

### DEC-027 — Status HTTP untuk kegagalan validasi

- **Status:** OPEN
- **Pertanyaan:** Contoh di Project Final Rules memakai `400 VALIDATION_ERROR`. Apakah validasi bisnis (ownership FK, saldo tidak cukup) juga 400, atau 422?
- **Rekomendasi (PROPOSED):** 400 `VALIDATION_ERROR` untuk validasi DTO; 422 dengan `code` spesifik (misalnya `INSUFFICIENT_BALANCE`) untuk pelanggaran business rule.

### DEC-028 — Casing field JSON

- **Status:** OPEN
- **Pertanyaan:** `camelCase` atau `snake_case` pada request/response? Project Final Rules menulis `createdAt`, sedangkan rancangan lama memakai `snake_case`.
- **Rekomendasi (PROPOSED):** `camelCase` di API (selaras TypeScript dan `packages/contracts`); `snake_case` di database melalui mapping Prisma.

### DEC-029 — Urutan default daftar transaksi

- **Status:** OPEN
- **Pertanyaan:** Project Final Rules menetapkan stable ordering `createdAt DESC, id DESC`. Apakah daftar transaksi boleh default diurutkan menurut `occurredAt DESC, id DESC`, yang lebih sesuai harapan pengguna?

### DEC-030 — Tipe dan skala nilai uang

- **Status:** OPEN
- **Pertanyaan:** Tipe penyimpanan nilai uang (misalnya `NUMERIC(19,4)` atau integer minor unit) dan representasinya di JSON.
- **Rekomendasi (PROPOSED):** `NUMERIC` presisi tetap di database, dikirim sebagai string desimal di JSON.

### DEC-031 — Versi PostgreSQL dan generation UUID v7

- **Status:** OPEN
- **Pertanyaan:** Versi PostgreSQL yang dipakai, dan apakah UUID v7 dibuat oleh database (`uuidv7()` tersedia sejak PostgreSQL 18) atau oleh aplikasi melalui Prisma.

### DEC-032 — Soft delete account dengan saldo bukan nol

- **Status:** OPEN
- **Rekomendasi (PROPOSED):** Tolak soft delete bila saldo bukan nol; pengguna memindahkan saldo lewat transfer terlebih dahulu.

### DEC-033 — Idempotency untuk transaksi non-transfer

- **Status:** OPEN
- **Pertanyaan:** Idempotency key wajib untuk transfer. Apakah juga wajib untuk pembuatan transaksi income/expense dan reversal?

### DEC-034 — Penyedia pengiriman email

- **Status:** OPEN
- **Pertanyaan:** Layanan email untuk verifikasi email dan password reset.

### DEC-035 — Akses sebelum email terverifikasi

- **Status:** OPEN
- **Pertanyaan:** Apakah pengguna dapat login dan memakai aplikasi sebelum email terverifikasi?

### DEC-036 — Tooling monorepo, package manager, dan testing

- **Status:** OPEN
- **Pertanyaan:** Package manager dan workspace tool, test framework unit/integration/e2e, cara menjalankan PostgreSQL untuk integration test, linter/formatter, dan CI.

### DEC-037 — Zona waktu untuk batas periode

- **Status:** OPEN
- **Pertanyaan:** Zona waktu yang dipakai untuk batas periode Dashboard/Reports. Settings MVP minimal hanya mencakup theme preference.
- **Rekomendasi (PROPOSED):** Default `Asia/Jakarta` untuk MVP, disimpan per pengguna agar siap dikembangkan.

### DEC-038 — Daftar tipe account

- **Status:** OPEN
- **Pertanyaan:** Nilai enum `accounts.type` (misalnya cash, bank, e-wallet).

### DEC-039 — Model bisnis dan metrik produk

- **Status:** OPEN
- **Pertanyaan:** Model bisnis dan metrik keberhasilan produk (sisa dari DEC-021).

### DEC-040 — Kategori wajib pada transaksi

- **Status:** OPEN
- **Pertanyaan:** Apakah setiap transaksi income/expense wajib memiliki `category_id`?
- **Rekomendasi (PROPOSED):** Wajib, agar breakdown kategori pada Reports lengkap; system categories menyediakan pilihan umum seperti "Lainnya".

---

## Template keputusan baru

### DEC-XXX — Judul

- **Status:** PROPOSED / APPROVED / OPEN / DEPRECATED / IMPLEMENTED
- **Tanggal:**
- **Konteks:**
- **Keputusan:**
- **Alternatif:**
- **Alasan:**
- **Konsekuensi:**
