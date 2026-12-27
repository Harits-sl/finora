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

Per 25 Desember 2026 (Phase 1 dan backend Phase 2 selesai): DEC-009, DEC-019, DEC-034, DEC-035, DEC-048, dan DEC-049 berstatus IMPLEMENTED. Keputusan yang baru sebagian terimplementasi tetap APPROVED dengan baris **Implementasi** yang menyebut bagian yang sudah dan yang belum: DEC-007, DEC-018, DEC-027, DEC-031, DEC-033, DEC-036, DEC-042, DEC-045, DEC-046, DEC-047, DEC-050. Bagian IMPLEMENTED tetap mengikat seperti APPROVED.

---

## Bagian 1 — Keputusan APPROVED

### DEC-001 — Arsitektur modular dan daftar modul

- **Status:** APPROVED
- **Tanggal:** 17 Desember 2026; diperbarui 20 Desember 2026 (Project Final Rules §4)
- **Keputusan:** Modul domain FINORA: Authentication, Accounts, Transactions (dengan Categories sebagai sub-domain untuk MVP), Dashboard, Reports, Budgets, Goals, AI Assistant, Settings. Domain modules berdiri sendiri dan tidak menjadi submodule Dashboard. Authentication adalah modul tersendiri.
- **Konsekuensi:** Dashboard hanya menyajikan ringkasan dari domain lain. Dashboard dan Reports wajib memakai canonical business calculations yang sama. Ledger, saldo, dan opening balance dimiliki Accounts; transaksi, reversal, dan transfer dimiliki Transactions (DEC-023). Rujuk `../03-architecture/module-architecture.md`.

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

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 20 Desember 2026 (Project Final Rules §3)
- **Implementasi:** sudah: monorepo dua aplikasi, Next.js, NestJS, Prisma 7, PostgreSQL 18. Belum: deployment VPS (Phase 5).
- **Keputusan:** **Modular Monorepo — Two Applications**.
  - `apps/web`: Next.js frontend.
  - `apps/api`: NestJS backend REST API.
  - `packages/contracts`: shared API contracts.
  - `packages/shared`: reusable utilities yang benar-benar digunakan bersama.
  - Node.js 24, TypeScript, Prisma ORM 7, PostgreSQL, deployment ke VPS.
- **Aturan:** satu repository; satu PostgreSQL database; dua aplikasi dengan proses runtime terpisah; business logic hanya di NestJS; frontend tidak mengakses Prisma/PostgreSQL secara langsung; tanpa microservices untuk MVP; Redis bukan dependency wajib MVP; tidak menambah infrastruktur atau dependency tanpa kebutuhan nyata.
- **Versi PostgreSQL:** PostgreSQL 18 (DEC-031).
- **Ditetapkan kemudian:** tooling monorepo, package manager, dan test framework (DEC-036); pengiriman email lewat SMTP (DEC-034).

### DEC-008 — Ruang lingkup MVP

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §5)
- **Core MVP:** Authentication, Accounts, Categories, Transactions, Transfers, Dashboard.
- **Optional MVP:** Basic Reports; Minimal Settings termasuk theme preference.
- **Post-MVP:** Budgets, Goals, CSV Export, Recurring Transactions, CSV Import, AI Assistant, Native Mobile Application.
- **Konsekuensi:** Fitur Post-MVP tidak diimplementasikan pada MVP tanpa persetujuan pengguna. Tingkat "Deferred" pada dokumen lama digantikan oleh Post-MVP. Rujuk `../01-product/mvp-scope.md`.

### DEC-009 — Authentication dan session

- **Status:** IMPLEMENTED (25 Desember 2026)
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
- **Ditetapkan kemudian:** verifikasi email wajib sebelum login (DEC-035).
- **Ditetapkan kemudian:** mekanisme CSRF dan penyimpanan rate limit (DEC-047: signed double-submit + pemeriksaan `Origin`; `@nestjs/throttler` in-memory); pengiriman email (DEC-034: SMTP lewat `nodemailer`, penyedia produksi dipilih saat deployment).

### DEC-010 — Transfer antar rekening

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Transfer)
- **Keputusan:** Transfer adalah Core MVP dan direpresentasikan sebagai entitas `transfers` tersendiri dengan ID unik. Satu transfer menghasilkan dua ledger entries yang mereferensikan transfer yang sama: debit pada rekening sumber, credit pada rekening tujuan. Kedua rekening harus milik user yang sama dan ber-currency sama. Transfer dan kedua ledger entries disimpan dalam satu database transaction. Idempotency key wajib untuk mencegah duplikasi akibat retry (mekanisme: tabel `idempotency_keys`, DEC-033). Transfer reversal membalik kedua sisi secara atomik.
- **Konsekuensi:** Transfer tidak dihitung sebagai pemasukan maupun pengeluaran.

### DEC-011 — Saldo akun: Hybrid Stored Balance + Ledger

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Balance)
- **Keputusan:** Ledger adalah source of truth; `accounts.balance` adalah stored balance untuk pembacaan cepat. Ledger dan stored balance diperbarui atomik. Concurrency ditangani dengan locking atau atomic database updates. Rekonsiliasi harus dapat menghitung ulang balance dari ledger. Saldo tidak boleh negatif pada MVP; pengeluaran dan transfer ditolak bila saldo tidak mencukupi, dan validasinya aman terhadap transaksi bersamaan.
- **Penjelasan:** aturan saldo tidak negatif berlaku pada saldo aktual saat ini; saldo historis boleh negatif (DEC-041).
- **Opening balance:** dicatat sebagai ledger entry `OPENING_BALANCE` (DEC-026).

### DEC-012 — Reversal dan penghapusan

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Reversal, Deletion)
- **Keputusan:**
  - Financial transactions tidak dihapus langsung; pembatalan memakai reversal. Transaksi asli tetap disimpan.
  - Reversal mereferensikan transaksi asli, wajib menyimpan alasan, dan hanya boleh terjadi satu kali per transaksi (dicegah oleh database constraint).
  - Koreksi = reversal + transaksi pengganti.
  - Transfer reversal membalik kedua sisi secara atomik.
  - Satu tabel `reversals` untuk pembatalan transaksi dan transfer; entry ledger-nya `REVERSAL` (DEC-043).
  - Accounts dan user-created categories memakai soft delete. Built-in categories tidak dihapus, hanya dapat disembunyikan.
  - Sessions dan expired tokens boleh di-hard delete.
- **Konsekuensi:** Tidak ada endpoint `DELETE` untuk transaksi maupun transfer. Audit trail terpisah tidak ditambahkan karena ledger dan reversal sudah mempertahankan histori finansial.
- **Field yang dapat diedit:** lihat DEC-024.
- **Perlakuan reversal pada laporan dan saldo:** lihat DEC-025.
- **Soft delete rekening bersaldo:** ditolak dengan `ACCOUNT_BALANCE_NOT_ZERO` (DEC-032).

### DEC-013 — Currency

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Currency)
- **Keputusan:** IDR satu-satunya mata uang MVP. Schema siap multi-currency: relevant financial entities memiliki `currency_code` dengan default `IDR`. Mata uang tidak boleh dicampur dalam balance calculations. Currency conversion tidak tersedia pada MVP.
- **Tipe nilai uang:** `NUMERIC(19,4)`, Decimal di backend, string di API (DEC-030).

### DEC-014 — Kategori hybrid

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §8)
- **Keputusan:** Built-in system categories + user-created categories. System categories tidak dihapus permanen dan dapat disembunyikan per pengguna. User-created categories memiliki ownership dan memakai soft delete. Backend memvalidasi ownership dan availability kategori. Kategori yang telah dipakai transaksi mempertahankan referential integrity.
- **Kategori wajib dan "Lainnya":** transaksi income/expense wajib berkategori dengan tipe yang cocok; "Lainnya" untuk income dan expense tidak dapat dihapus atau disembunyikan (DEC-040).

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

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 20 Desember 2026 (Project Final Rules §11)
- **Implementasi:** sudah: prefix `/api/v1`, RFC 9457 Problem Details dengan `code` dan `errors`, validasi DTO class-validator, DTO request dan response terpisah, OpenAPI dari `@nestjs/swagger`. pagination page-based (`PaginationQuery`, `page` dan `pageSize`, meta `totalItems`/`totalPages`) dipakai `GET /accounts` dan ledger rekening (tahap 3.2). Daftar transaksi memakainya sejak tahap 3.4. Daftar transfer memakainya sejak tahap 3.5.
- **Keputusan:** REST, prefix `/api/v1`, JSON, cookie-based session authentication, validasi DTO NestJS dengan class-validator dan class-transformer, OpenAPI/Swagger sebagai API contract resmi, page-based pagination dengan stable ordering `createdAt DESC, id DESC`, format error RFC 9457 Problem Details dengan `code` internal yang stabil dan `errors` untuk validasi field. Request DTO dan Response DTO terpisah; database entity tidak diekspos.
- **Ditetapkan kemudian:** status HTTP dan katalog error code: DEC-027. Penamaan field JSON: DEC-028. Urutan default daftar transaksi, transfer, dan ledger: DEC-029. Idempotency operasi finansial: DEC-033.

### DEC-019 — Primary key

- **Status:** IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 20 Desember 2026 (Project Final Rules §10)
- **Keputusan:** UUID v7 untuk primary key tabel utama, tipe native `uuid` PostgreSQL, foreign key bertipe sama. Strategi tidak dicampur tanpa alasan terdokumentasi.
- **Generation:** database native `uuidv7()`; generation di aplikasi dilarang (DEC-031).

### DEC-020 — Design tokens

- **Status:** APPROVED sebagian
- **Tanggal:** 20 Desember 2026 (Project Final Rules §12)
- **Keputusan:** Typography Inter; base spacing 4px; card radius 12px; input/button radius 8px; large container radius 16px; target aksesibilitas WCAG AA.
- **Warna tema (APPROVED 25 Desember 2026):** token netral (background, surface, surface-muted, text-primary/secondary/muted, border, border-input), aksi (action dan hover/active, link, focus-ring, accent dan hover), serta semantik success/warning/danger/info untuk light dan dark. Nilai dan kontras WCAG-nya di `../02-design/color-palette.md`, satu-satunya rujukan nilai warna. Semua pasangan teks memenuhi 4.5:1 dan batas komponen memenuhi 3:1; accent tidak dipakai sebagai success; tautan dark mode memakai `#5B9FFF`. Warna brand DEC-005 tidak berubah.
- **Tipografi, shadow, breakpoint (APPROVED 25 Desember 2026):** skala tipografi `xs` 12/16 sampai `3xl` 30/36 (line-height kelipatan 4px), ketebalan 400–700, angka keuangan `tabular-nums`; shadow `sm`/`md`/`lg` untuk card, dropdown/popover, dan dialog, dengan card dark mode memakai border tanpa shadow; breakpoint bawaan Tailwind (640/768/1024/1280/1536), lebar minimum 360px, sidebar menjadi drawer di bawah 1024px. Rincian di `../02-design/design-system.md`.
- **Masih OPEN:** warna grafik dan kategori transaksi (ditunda ke fase Dashboard).

### DEC-021 — Konteks produk

- **Status:** APPROVED sebagian
- **Tanggal:** 20 Desember 2026 (Project Final Rules §1)
- **Keputusan:** Pengguna individu; pasar awal Indonesia; mata uang utama IDR.
- **Masih OPEN:** model bisnis dan metrik keberhasilan produk. Persona tetap hipotesis.

### DEC-022 — Kepemilikan satu pengguna

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026 (Project Final Rules §7 Account Ownership)
- **Keputusan:** Setiap account dimiliki satu user dan user hanya dapat mengakses datanya sendiri. Multi-user / shared household tidak didukung.

### DEC-024 — Field transaksi yang dapat diedit tanpa reversal

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Keputusan:**
  - `note` dan `category_id` boleh diedit langsung.
  - `amount`, `type`, `account_id`, `occurred_at`, dan `currency_code` hanya boleh dikoreksi melalui reversal dan transaksi pengganti.
  - Transaksi yang sudah di-reverse tidak boleh diedit lagi, termasuk metadata.
  - Perubahan metadata memperbarui `updated_at`.
  - Perubahan metadata tidak boleh mengubah ledger entries maupun saldo.
  - Audit trail perubahan metadata tidak diwajibkan untuk MVP.
- **Konsekuensi (DEC-024):** Perubahan kategori memengaruhi laporan historis: breakdown kategori pada Reports untuk periode lampau mengikuti kategori terbaru. Nilai kategori sebelumnya tidak disimpan. Edit tetap wajib memvalidasi ownership, availability, dan kecocokan tipe kategori; `category_id` tidak boleh dikosongkan (DEC-040).

### DEC-025 — Perlakuan reversal pada laporan dan saldo

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Keputusan — laporan transaksi:**
  - Transaksi yang sudah di-reverse dikeluarkan dari total periode transaksi aslinya; periode transaksi asli dikoreksi secara historis.
  - Reversal tidak dihitung sebagai pemasukan atau pengeluaran pada periode reversal.
  - Transaksi pengganti dihitung berdasarkan `occurred_at` miliknya sendiri.
- **Keputusan — ledger dan saldo rekening:**
  - Transaksi asli dan reversal tetap tersimpan di ledger.
  - Reversal memengaruhi saldo pada tanggal reversal dibuat.
  - Saldo historis tidak ditulis ulang seolah-olah reversal terjadi pada tanggal transaksi asli.
  - Saldo historis dihitung berdasarkan ledger entries yang efektif sampai tanggal yang diminta.
- **Konsekuensi:**
  - Laporan transaksi periode lampau dapat berubah.
  - Riwayat saldo rekening tetap mengikuti waktu pergerakan saldo sebenarnya.
  - Laporan aktivitas transaksi (pemasukan, pengeluaran, net cashflow) dan perubahan saldo adalah dua jenis perhitungan berbeda, sehingga untuk periode yang memuat reversal, net cashflow tidak harus sama dengan selisih saldo awal dan akhir periode.
  - `ledger_entries` memerlukan waktu efektif (`effective_at`). Waktu efektif entry reversal adalah waktu reversal dibuat. Waktu efektif entry transaksi dan transfer asli ditetapkan di DEC-041.

### DEC-041 — Waktu efektif ledger entry dan aturan saldo historis

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Konteks:** DEC-025 menetapkan saldo historis dihitung dari ledger entries yang efektif sampai tanggal yang diminta, tetapi waktu efektif entry transaksi dan transfer asli belum ditetapkan.
- **Keputusan — penetapan `effective_at`:**

  | Ledger entry | `effective_at` |
  |---|---|
  | Transaksi asli | `occurred_at` transaksi |
  | Transfer keluar (debit) | `occurred_at` transfer |
  | Transfer masuk (credit) | `occurred_at` transfer |
  | Reversal | Waktu reversal dibuat (`reversals.created_at`) |

- **Keputusan — aturan saldo:**
  - Saldo aktual saat ini wajib tidak negatif.
  - Expense dan transfer ditolak bila saldo aktual tidak mencukupi.
  - Validasi harus aman terhadap transaksi bersamaan.
  - Saldo historis boleh negatif akibat pencatatan transaksi mundur.
- **Keputusan — pemisahan timestamp:**
  - `occurred_at`: waktu kejadian menurut pengguna.
  - `effective_at`: waktu efektif untuk perhitungan saldo historis.
  - `created_at`: waktu pencatatan ke sistem.
- **Keputusan — prinsip implementasi:**
  - Saldo saat ini dan saldo historis memakai perhitungan berbeda.
  - Validasi saldo saat ini tidak boleh bergantung pada urutan `effective_at`.
  - Ledger tetap menjadi source of truth.
- **Konsekuensi:**
  - Aturan saldo tidak negatif (DEC-011) berlaku pada saldo aktual saat ini (`accounts.balance`), bukan pada setiap titik saldo historis.
  - Riwayat saldo dan endpoint saldo historis dapat menampilkan nilai negatif; UI dan API contract harus mengizinkannya.
  - Entry opening balance efektif pada waktu rekening dibuat (DEC-026).

### DEC-026 — Opening balance

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Implementasi:** sudah (tahap 3.2): `POST /accounts` membuat rekening, ledger entry `OPENING_BALANCE` (hanya bila saldo awal > 0, `effective_at` = `accounts.created_at`), dan saldo awal dalam satu database transaction lewat posting service.
- **Konteks:** Saldo awal rekening harus tercatat agar saldo dapat direkonsiliasi sepenuhnya dari ledger (DEC-011) tanpa dihitung sebagai pemasukan.
- **Keputusan — pembuatan:**
  - Saat rekening dibuat, sistem membuat ledger entry khusus dengan entry type `OPENING_BALANCE` dan source `ACCOUNT_OPENING`.
  - Direction: credit. `amount` mengikuti saldo awal yang dimasukkan pengguna.
  - `effective_at` mengikuti waktu rekening dibuat; `created_at` mengikuti waktu ledger entry dibuat.
  - Jika saldo awal Rp0, tidak dibuat ledger entry.
- **Keputusan — integritas:**
  1. Satu rekening maksimal memiliki satu opening balance entry.
  2. Opening balance harus terhubung dengan rekening pemiliknya.
  3. Opening balance tidak boleh dibuat melalui endpoint transaksi biasa.
  4. Pembuatan rekening, opening balance, dan inisialisasi `accounts.balance` harus atomik.
  5. Rekonsiliasi saldo harus memasukkan opening balance.
  6. Opening balance tidak boleh diedit atau dihapus.
- **Keputusan — laporan:** opening balance tidak dihitung sebagai income atau expense, tidak masuk net cashflow, dan tidak masuk breakdown kategori, tetapi tetap terlihat dalam riwayat rekening sebagai saldo pembukaan.
- **Keputusan — koreksi:** kesalahan saldo awal dikoreksi melalui transaksi biasa, bukan dengan mengedit opening balance.
- **Konsekuensi:**
  - `ledger_entries` memerlukan penanda entry type dan source, karena opening balance tidak memiliki transaksi, transfer, atau reversal sebagai sumber.
  - Opening balance tidak dapat direversal, karena reversal hanya mereferensikan transaksi atau transfer (DEC-012).
  - Saldo awal tidak boleh negatif (DEC-011).
  - Transaksi yang dicatat mundur sebelum rekening dibuat menghasilkan saldo historis sebelum opening balance; hal ini diperbolehkan oleh DEC-041.
  - Koreksi saldo awal melalui transaksi biasa ikut tercatat sebagai income atau expense pada laporan.

### DEC-030 — Tipe nilai uang

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Konteks:** Nilai uang tidak boleh kehilangan presisi di database, backend, API, maupun frontend.
- **Keputusan — database:**
  - Semua kolom nominal finansial memakai PostgreSQL `NUMERIC(19,4)`.
  - Tidak memakai `FLOAT`, `REAL`, atau `DOUBLE PRECISION`.
  - Maksimum 15 digit integer dan 4 digit desimal.
  - Input dengan lebih dari 4 angka desimal ditolak, bukan dibulatkan diam-diam.
- **Keputusan — backend:**
  - Memakai `Prisma.Decimal`.
  - Seluruh operasi aritmetika finansial memakai Decimal.
  - Nominal tidak dikonversi menjadi JavaScript `number` untuk perhitungan.
  - Validasi presisi dan skala dilakukan di backend.
- **Keputusan — API:**
  - Semua nominal dikirim dan diterima sebagai JSON string.
  - Format output selalu empat angka desimal, misalnya `"150000.0000"`.
  - Notasi eksponensial, `NaN`, dan `Infinity` tidak diterima.
- **Keputusan — frontend:**
  - Nilai nominal tetap string selama pertukaran data.
  - JavaScript `number` tidak dipakai untuk kalkulasi uang.
  - Tampilan IDR boleh diformat tanpa angka desimal, misalnya Rp150.000.
  - Formatting tampilan tidak mengubah nilai sumber.
- **Cakupan:** seluruh modul finansial, termasuk Accounts, Transactions, Transfers, Ledger, Dashboard, dan Reports (serta Budgets dan Goals saat dirilis).
- **Konsekuensi:**
  - Contoh JSON di dokumen API memakai empat angka desimal.
  - Nilai yang melebihi 15 digit integer ditolak sebagai validation error. Operasi yang membuat `accounts.balance` melampaui batas `NUMERIC(19,4)` juga harus ditolak; backend memvalidasinya sebelum menulis (PROPOSED), karena database tetap akan menolak.
  - Agregat yang tidak disimpan (misalnya total saldo Dashboard) dihitung dengan Decimal dan tidak dibatasi kolom.

### DEC-031 — PostgreSQL dan UUID v7

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 20 Desember 2026
- **Implementasi:** sudah: PostgreSQL 18, `DEFAULT uuidv7()` di semua primary key utama tanpa generator aplikasi, dan test lokal yang memeriksa UUID versi 7. CI GitHub Actions (tahap 3.0) menjalankan test UUID v7 pada PostgreSQL 18. Belum: environment staging dan produksi.
- **Konteks:** DEC-019 menetapkan UUID v7 tetapi belum menetapkan versi PostgreSQL dan generator UUID-nya.
- **Keputusan:**

  | Komponen | Keputusan |
  |---|---|
  | Database | PostgreSQL 18 |
  | Minimum versi | PostgreSQL 18 |
  | Primary key | UUID v7 |
  | Generator | Database native `uuidv7()` |
  | Prisma | `@default(dbgenerated("uuidv7()")) @db.Uuid` |
  | UUID generation di aplikasi | Dilarang |
  | Application fallback | Tidak ada |

- **Aturan implementasi:**
  1. Semua primary key utama memakai UUID v7.
  2. Foreign key memakai PostgreSQL native UUID.
  3. Database menjadi satu-satunya generator UUID.
  4. Prisma, raw SQL, seed, dan jalur insert lainnya memakai default database.
  5. Tidak boleh ada fallback generator UUID di aplikasi.
  6. Development, testing, staging, dan production memakai PostgreSQL 18 atau lebih baru.
  7. CI wajib memverifikasi bahwa UUID yang dihasilkan adalah v7.
  8. Gunakan patch release PostgreSQL 18 terbaru.
- **Contoh Prisma:**

  ```prisma
  model User {
    id String @id @default(dbgenerated("uuidv7()")) @db.Uuid
  }
  ```

- **Konsekuensi:**
  - Insert tidak mengirim `id`; aplikasi memperoleh ID dari baris yang dikembalikan database.
  - Prisma `@default(uuid())`, `@default(uuid(7))`, `crypto.randomUUID()`, dan library `uuid` tidak dipakai untuk primary key.
  - Tabel tanpa identitas sendiri (`hidden_categories` dengan composite PK, `user_settings` dengan PK `user_id`) tidak memakai `uuidv7()`; pengecualian ini sudah tercatat di data dictionary.

### DEC-023 — Kepemilikan modul Transfer dan Ledger

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Implementasi:** sudah (tahap 3.1, 26 Desember 2026): `AccountsPostingService` dan `AccountsReconciliationService` di `apps/api/src/modules/accounts/`, dengan integration test atomicity, concurrency, deadlock, dan test tooling `balance-write-path.spec.ts` yang menjaga aturan 8. Accounts API (tahap 3.2) sudah memakainya untuk opening balance. Transactions (tahap 3.4) memakainya untuk income dan expense. Transfer (tahap 3.5) memakainya sebagai satu batch debit dan credit. Reversal (tahap 3.6) memakainya untuk entry `REVERSAL`. Belum: reconciliation terjadwal.
- **Konteks:** Perubahan saldo harus melalui satu jalur agar aturan saldo tidak negatif, locking, dan rekonsiliasi hanya ditegakkan di satu tempat.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Pemilik `ledger_entries` | Accounts |
  | Pemilik `accounts.balance` | Accounts |
  | Pemilik validasi saldo | Accounts |
  | Pemilik locking dan atomic balance update | Accounts |
  | Pemilik reconciliation | Accounts |
  | Pemilik transaksi dan reversal | Transactions |
  | Pemilik Transfer entity dan proses transfer | Transactions |
  | Pemilik opening balance | Accounts |
  | Jalur penulisan ledger | Satu public posting service milik Accounts |
  | Arah dependensi | Transactions → Accounts |
  | Ledger module terpisah | Tidak untuk MVP |

- **Aturan implementasi wajib:**
  1. Semua perubahan saldo harus melalui Accounts posting service.
  2. Semua pembuatan ledger entry harus melalui jalur posting tersebut.
  3. Modul pemanggil mengendalikan database transaction.
  4. Accounts menerima `Prisma.TransactionClient` agar semua operasi berada dalam database transaction yang sama.
  5. Tidak boleh ada nested transaction independen di dalam posting service.
  6. Transfer memproses debit dan credit sebagai satu batch atomik.
  7. Penguncian akun transfer dilakukan berdasarkan urutan ID yang konsisten untuk mengurangi risiko deadlock.
  8. Modul lain dilarang mengubah `accounts.balance` atau `ledger_entries` secara langsung.
- **Urutan implementasi fondasi backend:**
  1. Database schema dan migration.
  2. Accounts module dan posting service.
  3. Opening balance.
  4. Transactions module.
  5. Transfer.
  6. Reversal.
  7. Reconciliation dan pengujian integritas saldo.
- **Konsekuensi dan batas modul:**
  - Transactions dan Transfer tidak membangun mekanisme saldo sendiri; urutan implementasi di atas mengikuti hal ini.
  - Accounts tidak bergantung pada Transactions. Tidak ada dependensi siklik.
  - Tabel `transactions`, `transfers`, `reversals`, `categories`, dan `hidden_categories` dimiliki Transactions. Tabel `accounts` dan `ledger_entries` dimiliki Accounts.
  - Untuk opening balance, Accounts sendiri yang menjadi pemanggil sehingga mengendalikan database transaction pembuatan rekening.
  - Transfers bukan modul NestJS tersendiri. Path API `/api/v1/transfers` tetap, dilayani oleh modul Transactions.

### DEC-032 — Soft delete rekening bersaldo

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Implementasi:** sudah (tahap 3.2): `DELETE /accounts/{id}` mengunci baris (`FOR NO KEY UPDATE`), menolak saldo bukan nol dengan `ACCOUNT_BALANCE_NOT_ZERO`, lalu mengisi `deleted_at`; ledger tetap utuh dan posting ke rekening terhapus ditolak. Aman terhadap posting bersamaan (integration test).
- **Konteks:** Total saldo hanya menjumlahkan rekening aktif. Bila rekening bersaldo boleh dihapus, saldonya hilang dari Dashboard padahal ledger masih mencatatnya.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Rekening dengan saldo `0.0000` | Boleh soft delete |
  | Rekening dengan saldo positif | Soft delete ditolak |
  | Rekening dengan saldo negatif | Soft delete ditolak |
  | Error code | `ACCOUNT_BALANCE_NOT_ZERO` |
  | Ledger dan riwayat | Tetap dipertahankan |
  | Rekening terhapus | Tidak dapat digunakan untuk transaksi baru |
  | Rekonsiliasi | Tetap memperhitungkan ledger rekening tersebut |
  | Dashboard | Tidak masuk total saldo rekening aktif |

- **Aturan implementasi wajib:**
  1. Saldo diperiksa menggunakan `accounts.balance`.
  2. Pemeriksaan saldo dan soft delete harus aman terhadap transaksi bersamaan.
  3. Soft delete tidak boleh menghapus ledger entries.
  4. Rekening soft-deleted tidak boleh menerima posting ledger baru.
  5. Pengosongan saldo harus melalui transaksi finansial normal.
  6. Tidak boleh mengubah saldo secara langsung untuk memenuhi syarat penghapusan.
- **Konsekuensi:**
  - Soft delete dimiliki Accounts (DEC-023). Pemeriksaan `deleted_at` pada posting dilakukan oleh Accounts posting service di bawah lock yang sama dengan pemeriksaan saldo, sehingga soft delete dan posting bersamaan tidak dapat lolos keduanya.
  - Aturan 4 berlaku untuk semua posting, termasuk transfer masuk, reversal transaksi, dan transfer reversal yang menyentuh rekening soft-deleted; operasi tersebut ditolak.
  - Saldo negatif tidak seharusnya terjadi (DEC-011, DEC-041); penolakannya tetap ditulis eksplisit sebagai pertahanan berlapis.
  - `ACCOUNT_BALANCE_NOT_ZERO` dikembalikan dengan status 422 (DEC-027).

### DEC-040 — Kategori wajib pada transaksi

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Konteks:** Breakdown kategori pada Dashboard dan Reports harus lengkap tanpa kelompok "tanpa kategori".
- **Keputusan:**

  | Jenis | `category_id` |
  |---|---|
  | Income | Wajib (`NOT NULL`) |
  | Expense | Wajib (`NOT NULL`) |
  | Transfer | NULL (tidak memiliki kategori) |
  | Opening balance | NULL (tidak memiliki kategori) |

- **Aturan implementasi wajib:**
  1. Kategori income hanya boleh dipakai untuk transaksi income.
  2. Kategori expense hanya boleh dipakai untuk transaksi expense.
  3. Kategori sistem "Lainnya" tersedia terpisah untuk income dan expense.
  4. Kategori sistem "Lainnya" tidak dapat dihapus atau disembunyikan.
  5. Kategori tersembunyi atau soft-deleted tidak tersedia untuk transaksi baru.
  6. Transaksi historis tetap mempertahankan referensi kategori.
  7. UI boleh memakai "Lainnya" sebagai default, tetapi backend tetap memvalidasi.
  8. Perubahan kategori mengikuti DEC-024.
  9. Transfer dan opening balance tidak memiliki kategori.
- **Catatan database:** constraint harus membedakan transaksi bisnis dari jenis ledger entry. `NOT NULL` berlaku pada `transactions.category_id` (tabel yang hanya berisi income/expense), bukan pada `ledger_entries`, `transfers`, atau opening balance yang memang tidak memiliki kategori.
- **Konsekuensi:**
  - `ledger_entries` tidak memiliki kolom kategori; breakdown kategori dihitung dari `transactions` (DEC-025).
  - "Lainnya" perlu penanda di `categories` agar dapat dikenali tanpa bergantung pada nama (PROPOSED: `system_key`; APPROVED lewat DEC-046).
  - Kategori soft-deleted atau tersembunyi yang masih direferensikan transaksi lama tetap ditampilkan pada transaksi tersebut.
  - Error code pelanggaran aturan ini: `CATEGORY_TYPE_MISMATCH`, `CATEGORY_NOT_AVAILABLE`, `CATEGORY_NOT_HIDEABLE`, semuanya 422 (APPROVED, DEC-027).

### DEC-042 — Konvensi penulisan nilai enum

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 20 Desember 2026
- **Implementasi:** sudah: seluruh enum PostgreSQL dan Prisma memakai UPPER_SNAKE_CASE. Konstanta enum di API dan `packages/contracts` ditambahkan bersama endpoint yang memakainya: tipe rekening dan ledger (tahap 3.2), tipe transaksi (tahap 3.3).
- **Konteks:** Final Pre-Migration Audit (blocker B7) menemukan penulisan nilai enum yang tidak konsisten: sebagian lowercase (`income`, `debit`, `email_verification`), sebagian UPPER_SNAKE_CASE (`OPENING_BALANCE`, `ACCOUNT_OPENING` dari DEC-026).
- **Keputusan:** Semua nilai enum memakai **UPPER_SNAKE_CASE** di tiga lapisan:

  | Lapisan | Konvensi |
  |---|---|
  | PostgreSQL | UPPER_SNAKE_CASE |
  | Prisma | UPPER_SNAKE_CASE |
  | JSON API | UPPER_SNAKE_CASE |

  Contoh ilustrasi nilai di JSON (nama field mengikuti DEC-028 dan API contract):

  ```json
  {
    "type": "EXPENSE",
    "accountType": "E_WALLET",
    "theme": "DARK",
    "granularity": "MONTHLY"
  }
  ```

- **Aturan:**
  1. Tidak ada mapping enum lowercase ke uppercase.
  2. Semua request dan response API memakai nilai enum yang sama.
  3. Label UI tetap memakai bahasa Indonesia, bukan nilai enum internal.
  4. Enum baru wajib mengikuti konvensi ini.
  5. DEC-038 tetap konsisten karena memakai aturan global DEC-042.
- **Penerapan pada enum yang sudah ada:**

  | Enum | Nilai |
  |---|---|
  | `auth_tokens.purpose` | `EMAIL_VERIFICATION`, `PASSWORD_RESET` |
  | `categories.type`, `transactions.type` | `INCOME`, `EXPENSE` |
  | `ledger_entries.direction` | `DEBIT`, `CREDIT` |
  | `ledger_entries.entry_type` | `OPENING_BALANCE`, `INCOME`, `EXPENSE`, `TRANSFER_OUT`, `TRANSFER_IN`, `REVERSAL` (DEC-026, DEC-043) |
  | `ledger_entries.source_type` | `ACCOUNT_OPENING`, `TRANSACTION`, `TRANSFER`, `REVERSAL` (DEC-026, DEC-043) |
  | `user_settings.theme` | `LIGHT`, `DARK` |
  | `accounts.type` | `CASH`, `BANK`, `E_WALLET`, `OTHER` (DEC-038) |

- **Pembagian tanggung jawab:** DEC-042 mengatur penulisan nilai enum. DEC-028 mengatur konvensi nama field JSON (misalnya `camelCase` atau `snake_case`).
- **Konsekuensi:**
  - Enum baru langsung ditulis UPPER_SNAKE_CASE, termasuk `accounts.type` (DEC-038).
  - Nama tipe enum dan nama kolom tidak diatur oleh keputusan ini; kolom tetap `snake_case`.
  - Contoh JSON di dokumen API memakai nilai enum UPPER_SNAKE_CASE (APPROVED); nama field pada contoh mengikuti DEC-028 (APPROVED 24 Desember 2026).

### DEC-038 — Daftar tipe account

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Implementasi:** sudah (tahap 3.2): `type` divalidasi pada `POST` dan `PATCH /accounts`; mengubah `type` tidak menyentuh saldo atau ledger.
- **Konteks:** `accounts.type` adalah enum; nilainya harus ditetapkan sebelum migration pertama (Final Pre-Migration Audit, blocker B1).
- **Keputusan:** enum `accounts.type` memakai empat nilai:

  | Nilai | Keterangan |
  |---|---|
  | `CASH` | Uang tunai |
  | `BANK` | Rekening bank |
  | `E_WALLET` | Dompet digital |
  | `OTHER` | Jenis rekening lainnya |

- **Aturan implementasi:**
  1. PostgreSQL dan Prisma memakai enum yang sama.
  2. JSON API memakai UPPER_SNAKE_CASE, sesuai DEC-042.
  3. Kartu kredit tidak termasuk tipe rekening MVP.
  4. Semua tipe rekening tetap mengikuti aturan saldo aktual tidak negatif (DEC-011, DEC-041).
  5. Penambahan tipe baru harus melalui perubahan schema dan ADR.
- **Konsekuensi:**
  - Tipe rekening tidak memengaruhi business rule apa pun; tipe dipakai untuk label, ikon, dan pengelompokan tampilan.
  - Mengubah tipe lewat `PATCH /api/v1/accounts/{id}` tidak memengaruhi saldo maupun ledger.
  - Penambahan nilai enum memerlukan migration (`ALTER TYPE ... ADD VALUE`) dan pembaruan API contract.

### DEC-043 — Jenis dan sumber ledger entry

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Konteks:** DEC-026 menetapkan kolom `entry_type` dan `source_type` dengan nilai untuk opening balance, tetapi nilai untuk entry lain belum ditetapkan (Final Pre-Migration Audit, blocker B6).
- **Keputusan — makna kolom:**
  - `ledger_entries.entry_type`: jenis pergerakan saldo.
  - `ledger_entries.source_type`: jenis entitas sumber yang direferensikan.
  - Keduanya memiliki tanggung jawab berbeda dan tidak redundan.
- **Keputusan — kombinasi yang diizinkan:**

  | `entry_type` | `source_type` | `direction` | FK wajib |
  |---|---|---|---|
  | `OPENING_BALANCE` | `ACCOUNT_OPENING` | `CREDIT` | Tidak ada |
  | `INCOME` | `TRANSACTION` | `CREDIT` | `transaction_id` |
  | `EXPENSE` | `TRANSACTION` | `DEBIT` | `transaction_id` |
  | `TRANSFER_OUT` | `TRANSFER` | `DEBIT` | `transfer_id` |
  | `TRANSFER_IN` | `TRANSFER` | `CREDIT` | `transfer_id` |
  | `REVERSAL` | `REVERSAL` | `DEBIT` atau `CREDIT` | `reversal_id` |

  Kombinasi di luar tabel ditolak oleh database melalui CHECK constraint.
- **Keputusan — reversal:**
  - Satu tabel `reversals` merepresentasikan operasi pembatalan transaksi maupun transfer.
  - Semua ledger entries hasil pembatalan memakai `entry_type = REVERSAL` dan `source_type = REVERSAL`.
  - Seluruh entry dalam satu operasi reversal merujuk ke `reversal_id` yang sama.
  - Pembatalan transfer menghasilkan dua ledger entries yang diproses secara atomik.
  - Arah debit/kredit mengikuti dampak pembalikan terhadap saldo.
  - Validasi kecocokan entry dengan entitas sumber dilakukan oleh posting service.
- **Konsekuensi:**
  - Tabel `reversals` (sebelumnya PROPOSED) menjadi APPROVED sebagai satu-satunya sumber ledger entry reversal.
  - Arah entry reversal: pembatalan `INCOME` → `DEBIT`; pembatalan `EXPENSE` → `CREDIT`; pembatalan transfer → `CREDIT` pada rekening asal dan `DEBIT` pada rekening tujuan.
  - CHECK constraint hanya dapat memeriksa kolom dalam satu baris. Kecocokan `INCOME`/`EXPENSE` dengan `transactions.type`, account, amount, dan currency terhadap entitas sumber divalidasi posting service.
  - Nilai `INCOME`/`EXPENSE` muncul di dua tipe enum berbeda (`transactions.type` dan `ledger_entries.entry_type`).

### DEC-044 — Transaksi bertanggal masa depan dan referensi waktu

- **Status:** APPROVED
- **Tanggal:** 20 Desember 2026
- **Konteks:** Belum ada aturan apakah `occurred_at` boleh melewati waktu sekarang (Final Pre-Migration Audit, blocker B3). Bila diterima, `accounts.balance` berubah sebelum `effective_at` berlaku, sehingga saldo saat ini tidak sama dengan saldo historis pada saat ini.
- **Keputusan:**

  | Aturan | Keputusan |
  |---|---|
  | Transaksi masa depan | Ditolak |
  | `occurredAt` opsional | Ya |
  | Default `occurredAt` | Waktu server |
  | Transaksi backdated | Diizinkan |
  | Validasi | Backend |
  | Database CHECK berbasis `now()` | Tidak digunakan |
  | Waktu reversal | Selalu ditentukan server |
  | Penyimpanan timestamp | PostgreSQL `TIMESTAMPTZ` |
  | Zona waktu tampilan | Mengikuti pengaturan pengguna |

- **Detail implementasi yang dikunci:**
  - Backend mengambil satu referensi waktu server per request untuk validasi dan nilai default.
  - Perbandingan waktu dilakukan berdasarkan instant waktu, bukan string tanggal lokal.
  - Income, expense, dan transfer mengikuti aturan yang sama.
  - Reversal tidak menerima waktu kejadian dari pengguna.
  - Transaksi yang terjadi sebelum rekening dibuat tetap diperbolehkan sesuai DEC-041.
- **Konsekuensi:**
  - `occurred_at` tetap `NOT NULL` di database; opsionalitas hanya berlaku di API, karena backend selalu mengisi nilai default.
  - Semua entry yang sudah memengaruhi `accounts.balance` sudah berlaku pada saat ini; saldo saat ini sama dengan saldo historis pada waktu sekarang.
  - Referensi waktu per request yang sama dipakai untuk `reversals.created_at` dan `effective_at` entry `REVERSAL`, sehingga keduanya identik (DEC-041, DEC-043).
  - Pengaturan zona waktu pengguna, nilai default-nya, dan batas periode Dashboard/Reports ditetapkan di DEC-037.
  - Pencatatan rencana transaksi di masa depan tidak tersedia di MVP.

### DEC-033 — Idempotency untuk operasi finansial

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 20 Desember 2026
- **Implementasi:** sudah: infrastruktur `apps/api/src/common/idempotency/` (canonical JSON, decorator header, service) beserta test. sudah (tahap 3.2): `POST /accounts` (`CREATE_ACCOUNT`). sudah (tahap 3.4): `POST /transactions` (`CREATE_TRANSACTION`). sudah (tahap 3.5): `POST /transfers` (`CREATE_TRANSFER`).
- **Konteks:** Retry karena jaringan atau klik ganda dapat menggandakan operasi yang menulis ledger. Sebelumnya hanya transfer yang dilindungi idempotency key (DEC-010), dan schema transfer tidak dapat mendeteksi payload berbeda (Final Pre-Migration Audit, blocker B2 dan B4).
- **Keputusan — operasi:**

  | Operasi | `Idempotency-Key` |
  |---|---|
  | `POST /accounts` | Wajib |
  | `POST /transactions` | Wajib |
  | `POST /transfers` | Wajib |
  | `POST /transactions/{id}/reversal` | Tidak wajib |
  | `POST /transfers/{id}/reversal` | Tidak wajib |
  | `PATCH` | Tidak wajib |

  Reversal memakai unique constraint untuk mencegah pembatalan ganda; retry reversal yang sudah berhasil dapat menghasilkan `409 ALREADY_REVERSED`.
- **Keputusan — tabel `idempotency_keys`:**

  | Kolom | Fungsi |
  |---|---|
  | `id` | UUID v7 |
  | `user_id` | Pemilik key |
  | `operation` | Identitas operasi API |
  | `key` | `Idempotency-Key` dari klien |
  | `request_hash` | Hash payload yang dinormalisasi |
  | `resource_id` | ID resource hasil operasi |
  | `response_status` | Status HTTP hasil pertama |
  | `response_body` | Body respons pertama |
  | `created_at` | Waktu pencatatan |

  Constraint: `UNIQUE (user_id, operation, key)`.
- **Keputusan — perilaku:**

  | Kondisi | Perilaku |
  |---|---|
  | Key baru | Jalankan operasi |
  | Key sama, payload sama | Replay respons pertama |
  | Key sama, payload berbeda | `409 IDEMPOTENCY_KEY_REUSED` |
  | Dua request bersamaan dengan key sama | Hanya satu operasi dieksekusi |
  | Operasi gagal dan rollback | Tidak meninggalkan idempotency record sukses |

- **Aturan implementasi:**
  - Normalisasi payload sebelum menghitung hash.
  - Simpan idempotency record dan perubahan bisnis dalam satu database transaction.
  - Simpan status HTTP dan response body pertama.
  - Retensi permanen selama MVP.
  - Key berlaku dalam scope user dan operation.
  - Hapus mekanisme `transfers.idempotency_key` setelah migrasi ke tabel umum.
- **Sub-keputusan (APPROVED lewat DEC-047, IB-19):** hanya respons sukses (`201`) yang disimpan dan di-replay. Respons error, termasuk `INSUFFICIENT_BALANCE`, tidak disimpan; retry dengan key yang sama setelah error diproses ulang. Rekomendasi sebelumnya (menyimpan hasil final) tidak dipakai karena menyimpan error setelah rollback membutuhkan database transaction kedua.
- **Konsekuensi:**
  - Blocker B4 tertutup: `request_hash` mendeteksi payload berbeda untuk transfer, transaksi, dan pembuatan rekening.
  - DEC-010 tetap terpenuhi; idempotency transfer kini memakai tabel umum.
  - `response_body` berisi data finansial pengguna; tidak boleh dikembalikan ke pengguna lain dan tidak dicatat ke log.

### DEC-045 — Composite foreign key untuk ownership dan currency

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 20 Desember 2026
- **Implementasi:** sudah: seluruh composite unique dan composite FK di database, dengan constraint test. sudah (tahap 3.1): pemeriksaan kecocokan sumber di posting service. sudah (tahap 3.7): integration test ownership pada seluruh endpoint (`finance-integrity.spec.ts`).
- **Konteks:** Ownership (Project Final Rules §7) dan larangan mencampur currency (DEC-013) sebelumnya hanya PROPOSED untuk ditegakkan database (Final Pre-Migration Audit, blocker B5).
- **Keputusan — composite unique pada tabel induk:**

  | Tabel | Unique constraint |
  |---|---|
  | `accounts` | `(id, user_id, currency_code)` |
  | `transactions` | `(id, user_id, currency_code)` dan `(id, user_id)` |
  | `transfers` | `(id, user_id, currency_code)` dan `(id, user_id)` |
  | `reversals` | `(id, user_id)` |

- **Keputusan — composite foreign key:**
  - `transactions` → `accounts`: `(account_id, user_id, currency_code)`.
  - `transfers` → `accounts`: kedua rekening memakai `(account_id, user_id, currency_code)`.
  - `reversals` → `transactions` atau `transfers`: `(source_id, user_id)`.
  - `ledger_entries` → `accounts`: `(account_id, user_id, currency_code)`.
  - `ledger_entries` → `transactions` dan `transfers`: `(source_id, user_id, currency_code)`.
  - `ledger_entries` → `reversals`: `(reversal_id, user_id)`.

  `source_id` berarti kolom FK sumber yang ada: `transaction_id` atau `transfer_id` (DEC-043). Penjabaran per kolom:

  | Tabel anak | Kolom | Ke |
  |---|---|---|
  | `transactions` | `(account_id, user_id, currency_code)` | `accounts (id, user_id, currency_code)` |
  | `transfers` | `(from_account_id, user_id, currency_code)` | `accounts (id, user_id, currency_code)` |
  | `transfers` | `(to_account_id, user_id, currency_code)` | `accounts (id, user_id, currency_code)` |
  | `reversals` | `(transaction_id, user_id)` | `transactions (id, user_id)` |
  | `reversals` | `(transfer_id, user_id)` | `transfers (id, user_id)` |
  | `ledger_entries` | `(account_id, user_id, currency_code)` | `accounts (id, user_id, currency_code)` |
  | `ledger_entries` | `(transaction_id, user_id, currency_code)` | `transactions (id, user_id, currency_code)` |
  | `ledger_entries` | `(transfer_id, user_id, currency_code)` | `transfers (id, user_id, currency_code)` |
  | `ledger_entries` | `(reversal_id, user_id)` | `reversals (id, user_id)` |

- **Aturan tambahan:**
  - Reversal wajib memiliki tepat satu sumber: transaksi atau transfer.
  - Ledger entry wajib memiliki tepat satu FK sumber sesuai `source_type`.
  - Kombinasi `entry_type`, `source_type`, `direction`, dan FK mengikuti DEC-043.
  - Kecocokan rekening dengan sumber transaksi atau transfer tetap diperiksa posting service.
  - Integration test wajib menguji ownership dan currency mismatch.
  - Seluruh FK finansial memakai `ON DELETE RESTRICT`.
  - Kategori dan hidden category tetap divalidasi melalui service.
  - `idempotency_keys.resource_id` tidak memakai FK.
- **Konsekuensi:**
  - Database menolak relasi lintas pengguna dan lintas currency pada seluruh tabel finansial.
  - Karena `accounts.currency_code` menjadi bagian kunci yang direferensikan, currency rekening tidak dapat diubah selama ada transaksi, transfer, atau ledger entry yang merujuknya (aksi `ON UPDATE` default `NO ACTION` menolak perubahan).
  - FK dengan kolom nullable (`transaction_id`, `transfer_id`, `reversal_id`) hanya diperiksa bila kolom sumbernya terisi (`MATCH SIMPLE`, default PostgreSQL); kewajiban terisi dijaga CHECK constraint DEC-043.
  - Final Pre-Migration Audit: temuan M7 (kebijakan `ON DELETE`) tertutup.
- **Amandemen (APPROVED 23 Desember 2026, Schema & Constraint Catalog P-13):** PostgreSQL mewajibkan target FK berupa unique dengan kolom yang sama persis. FK `reversals` memakai `(transaction_id, user_id)` dan `(transfer_id, user_id)`, sehingga `transactions` dan `transfers` juga memiliki unique `(id, user_id)`, di samping unique tiga kolom untuk FK dari `ledger_entries`.

### DEC-046 — Schema & Constraint Catalog

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 23 Desember 2026
- **Implementasi:** sudah: seluruh constraint, index, trigger append-only, dan seed system categories di migration, dengan constraint test. sudah (tahap 3.1): P-17 (invariant query di `AccountsReconciliationService`) dan P-19 (`ACCOUNT_NOT_ACTIVE` di posting service). sudah (tahap 3.3): P-11 (termasuk penolakan nama system category) dan P-12 di `CategoriesService`. sudah (tahap 3.4): P-18 untuk respons transaksi. sudah (tahap 3.5): P-18 untuk respons transfer.
- **Konteks:** Final Pre-Migration Audit menyisakan temuan sedang M1–M5 dan M8–M10. Usulan penyelesaiannya dikumpulkan di `04-database/schema-constraint-catalog.md` sebagai P-01 sampai P-19 dan disetujui sebagai satu paket. P-13 dicatat sebagai amandemen DEC-045.
- **Keputusan:**
  - **P-01:** FK non-finansial juga `ON DELETE RESTRICT`; penghapusan akun pengguna tidak ada di MVP.
  - **P-02:** `currency_code` bertipe `char(3)` dengan CHECK `^[A-Z]{3}$`, default `IDR`.
  - **P-03:** CHECK `btrim(...) <> ''` untuk `users.display_name`, `accounts.name`, `categories.name`, `reversals.reason`. Batas panjang divalidasi DTO.
  - **P-04 (M1):** index dibuat bila dipakai query atau sudah tercakup unique/index yang diawali kolom FK; tidak ada index khusus pemeriksaan `RESTRICT` karena tabel induk finansial tidak di-hard delete. Daftar index ada di catalog.
  - **P-05 (M8):** `updated_at` pada `users`, `accounts`, `categories`, `transactions`, `user_settings`. Update lewat raw SQL wajib mengisinya dengan referensi waktu request (DEC-044).
  - **P-06 (M10):** backend menormalisasi email (`trim` + huruf kecil); database memakai `UNIQUE (email)` dan CHECK `email = lower(btrim(email))`.
  - **P-07:** CHECK `sessions.idle_expires_at <= absolute_expires_at`.
  - **P-08:** CHECK `accounts.deleted_at IS NULL OR balance = 0`.
  - **P-09:** composite FK `transactions (category_id, type)` → `categories (id, type)` dengan unique `(id, type)` pada `categories`.
  - **P-10 (M3):** setiap system category memiliki `system_key` unik (CHECK: wajib untuk system category, kosong untuk kategori pengguna). Seed melakukan upsert berdasarkan `system_key` dan dijalankan di semua environment, termasuk produksi. Daftar seed awal (14 kategori) ada di catalog.
  - **P-11 (M4):** nama kategori pengguna unik per pengguna per `type` tanpa membedakan huruf besar-kecil di antara kategori yang belum dihapus; nama system category unik per `type`; nama kategori pengguna yang sama dengan system category bertipe sama ditolak service. Error code `CATEGORY_NAME_TAKEN`.
  - **P-12:** aturan `hidden_categories` (hanya system category, bukan "Lainnya") ditegakkan service, tanpa trigger.
  - **P-13:** unique `(id, user_id)` tambahan pada `transactions` dan `transfers` (amandemen DEC-045).
  - **P-14:** pada `ledger_entries`: partial unique `(account_id) WHERE entry_type = 'OPENING_BALANCE'`; unique `transaction_id`, `(transfer_id, direction)`, `(reversal_id, direction)`; index `(account_id, effective_at, id)`.
  - **P-15:** trigger `BEFORE UPDATE OR DELETE` pada `ledger_entries` yang selalu menolak perubahan.
  - **P-16:** CHECK `char_length(idempotency_keys.key) BETWEEN 1 AND 255`.
  - **P-17 (M2):** invariant query SQL ledger ↔ sumber dijalankan integration test setelah setiap skenario finansial dan dipakai ulang oleh rekonsiliasi. Tidak ada deferred constraint trigger untuk MVP.
  - **P-18 (M5):** respons transaksi memuat `account` dan `category`, respons transfer memuat `fromAccount` dan `toAccount`, masing-masing `{ id, name, isDeleted }` (penamaan per DEC-028), termasuk untuk data yang sudah di-soft delete.
  - **P-19 (M9):** error code `ACCOUNT_NOT_ACTIVE` untuk setiap operasi finansial yang menyentuh rekening soft-deleted milik pengguna, termasuk reversal. Status HTTP 422 (DEC-027).
- **Konsekuensi:**
  - Temuan sedang M1–M10 Final Pre-Migration Audit tertutup (M6 oleh DEC-044, M7 oleh DEC-045).
  - CHECK, index parsial, expression index, dan trigger tidak dapat dinyatakan sepenuhnya di Prisma schema. Spike Prisma 7 + PostgreSQL 18 wajib memastikan konstruksi tersebut dapat dibuat dan tidak dihapus migration berikutnya, sebelum migration pertama ditulis. Bila spike menemukan konstruksi yang tidak dapat dipakai, penggantinya diputuskan pengguna.
- **Hasil spike dan amandemen (APPROVED 24 Desember 2026):** spike Prisma 7.10.1 + PostgreSQL 18.7 membuktikan seluruh konstruksi catalog dapat dibangun: `DEFAULT uuidv7()`, composite FK DEC-045 (termasuk FK opsional dengan kolom wajib bersama), FK `(category_id, type)`, CHECK, unique parsial `lower(name)`, dan trigger append-only. 17 uji perilaku menolak data yang melanggar, dan `migrate dev` berikutnya tidak menghasilkan drift. Keputusan implementasi:
  - Constraint yang tidak didukung penuh Prisma (CHECK, index parsial, expression index, trigger) ditulis sebagai **SQL manual** di file migration, termasuk partial unique opening balance. Preview feature Prisma `partialIndexes` tidak dipakai.
  - Database di semua environment dibangun hanya lewat file migration (`migrate dev`, `migrate reset`, `migrate deploy`); `prisma db push` tidak dipakai karena melewati SQL manual.
  - Setiap relasi Prisma menulis `onUpdate: NoAction` secara eksplisit, karena default Prisma `ON UPDATE CASCADE` akan membuat perubahan `accounts.currency_code` merambat ke transaksi dan ledger, bertentangan dengan DEC-045.
  - Relasi balik `reversals` di Prisma ditulis satu-ke-banyak (`reversals Reversal[]`) karena Prisma mewajibkan unique dengan kolom FK yang sama persis untuk relasi satu-ke-satu. Unique `transaction_id` dan `transfer_id` di database tetap menjamin paling banyak satu reversal; database tidak berubah.

### DEC-029 — Urutan default daftar transaksi, transfer, dan ledger

- **Status:** APPROVED
- **Tanggal:** 24 Desember 2026
- **Konteks:** Project Final Rules §11 menetapkan stable ordering `createdAt DESC, id DESC`. Transaksi boleh bertanggal mundur (DEC-041, DEC-044), sehingga urutan waktu pencatatan menaruh transaksi mundur di atas transaksi yang terjadi lebih baru.
- **Keputusan (pengecualian eksplisit dari §11, disetujui pengguna):**

  | Daftar | Urutan default |
  |---|---|
  | Transaksi, transfer, `recentTransactions` dashboard | `occurredAt DESC, createdAt DESC, id DESC` |
  | Ledger per rekening | `effectiveAt DESC, createdAt DESC, id DESC` |
  | Resource lain (rekening, kategori, session, dan seterusnya) | `createdAt DESC, id DESC` (§11) |

  - `id` tetap tie-breaker terakhir sehingga urutan stabil dan deterministik.
  - MVP tidak menyediakan parameter `sort` pilihan pengguna.
- **Konsekuensi:**
  - Index catalog DEC-046 disesuaikan: `transactions (user_id, occurred_at DESC, created_at DESC, id DESC)` menggantikan `(user_id, created_at DESC, id DESC)` dan `(user_id, occurred_at)`; `transactions (account_id, occurred_at DESC, created_at DESC, id DESC)` menggantikan `(account_id, created_at DESC, id DESC)`; `transfers (user_id, occurred_at DESC, created_at DESC, id DESC)` menggantikan `(user_id, created_at DESC, id DESC)`; `transfers (from_account_id, occurred_at DESC, created_at DESC, id DESC)` dan `(to_account_id, occurred_at DESC, created_at DESC, id DESC)` menggantikan index satu kolom; `ledger_entries (account_id, effective_at, created_at, id)` menggantikan `(account_id, effective_at, id)` dan `(account_id, created_at DESC, id DESC)`.
  - Pagination berbasis halaman dapat bergeser bila transaksi bertanggal mundur dicatat saat pengguna sedang membuka halaman berikutnya. Diterima untuk MVP; hal yang sama juga terjadi dengan urutan `createdAt`.

### DEC-037 — Zona waktu pengguna dan batas periode

- **Status:** APPROVED
- **Tanggal:** 24 Desember 2026
- **Konteks:** Waktu disimpan sebagai instant (DEC-044). Periode Dashboard dan Reports berupa tanggal lokal, sehingga perlu zona waktu untuk mengubahnya menjadi rentang instant. Indonesia memiliki tiga zona waktu, dan Dashboard (Core) membutuhkan zona waktu walaupun Settings hanya Optional MVP.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Lokasi | Kolom `users.timezone`, bukan `user_settings` |
  | Format | Nama zona IANA |
  | Nilai MVP | `Asia/Jakarta` (WIB), `Asia/Makassar` (WITA), `Asia/Jayapura` (WIT), dijaga CHECK; perluasan lewat migration |
  | Default | `Asia/Jakarta` saat registrasi, tanpa deteksi otomatis dari browser |
  | Perubahan | Lewat `PATCH /settings` bila Settings dibangun; tanpa Settings semua pengguna memakai `Asia/Jakarta` |
  | Batas periode | `dateFrom`/`dateTo` adalah tanggal lokal (`YYYY-MM-DD`) menurut zona pengguna; rentang setengah terbuka `[dateFrom 00:00, (dateTo + 1 hari) 00:00)` |
  | Zona acuan | Zona pengguna saat laporan diminta; mengganti zona menghitung ulang laporan lama dengan zona baru |
  | Awal minggu | Senin (ISO 8601) untuk granularity `WEEKLY` |
  | Implementasi | Satu fungsi canonical di backend mengubah tanggal lokal menjadi instant awal dan akhir. Query memakai `occurred_at >= :start AND occurred_at < :end`; pengelompokan per hari, minggu, atau bulan memakai `AT TIME ZONE :tz` |

- **Konsekuensi:**
  - `user_settings` tidak memiliki kolom `timezone`.
  - Zona waktu tampilan (DEC-044) memakai `users.timezone`.
  - Pengguna di luar ketiga zona Indonesia belum dapat memilih zonanya di MVP.

### DEC-028 — Penamaan field JSON dan Prisma

- **Status:** APPROVED
- **Tanggal:** 24 Desember 2026
- **Konteks:** Database memakai `snake_case`, sedangkan contoh API memakai `camelCase` sebagai usulan. DEC-046 (P-18) menyerahkan penamaan objek ringkasan referensi ke keputusan ini. Penulisan nilai enum diatur DEC-042.
- **Keputusan:**

  | Aspek | Aturan | Contoh |
  |---|---|---|
  | Field JSON (request, response, query parameter) | `camelCase` | `occurredAt`, `currencyCode`, `dateFrom` |
  | Kolom database | `snake_case` | `occurred_at` |
  | Prisma | Field `camelCase` + `@map("snake_case")`; model `PascalCase` tunggal + `@@map("snake_case_jamak")` | `model LedgerEntry` → `ledger_entries` |
  | Timestamp | Akhiran `At` | `createdAt`, `effectiveAt` |
  | Boolean | Awalan `is` | `isSystem`, `isHidden`, `isDeleted` |
  | ID di request | `xxxId` | `accountId`, `fromAccountId` |
  | Relasi di response | Hanya objek ringkasan, tanpa `xxxId` ganda | `"account": { "id", "name", "isDeleted" }` |
  | Kunci `errors` (RFC 9457) | Nama field request, `camelCase` | `"errors": { "occurredAt": [...] }` |
  | Header HTTP | Nama standar | `Idempotency-Key` |
  | Nilai enum | UPPER_SNAKE_CASE (DEC-042) | `E_WALLET` |

- **Konsekuensi:**
  - Objek ringkasan P-18 (DEC-046) berbentuk `{ id, name, isDeleted }`; respons transaksi dan transfer tidak memuat `accountId`, `categoryId`, `fromAccountId`, atau `toAccountId`.
  - Bentuk request dan response berbeda untuk relasi: request mengirim `accountId`, response mengembalikan `account.id`. Perbedaan ini dicatat di OpenAPI.
  - Tipe di `packages/contracts` dipakai langsung oleh `apps/web` dan `apps/api` tanpa konversi nama.

### DEC-027 — Status HTTP dan katalog error code

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 24 Desember 2026
- **Implementasi:** sudah: katalog error code di `packages/contracts` dan filter Problem Details; code autentikasi (`VALIDATION_ERROR`, `UNAUTHENTICATED`, `CSRF_INVALID`, `NOT_FOUND`, `RATE_LIMITED`, `INTERNAL_ERROR`) dipakai dan teruji. Code domain finansial dipakai sejak `ACCOUNT_BALANCE_NOT_ZERO` (tahap 3.2) serta `CATEGORY_NAME_TAKEN` dan `CATEGORY_NOT_HIDEABLE` (tahap 3.3). Code transaksi dipakai sejak tahap 3.4. Code transfer dipakai sejak tahap 3.5, `ALREADY_REVERSED` untuk reversal sejak tahap 3.6.
- **Konteks:** Katalog error code menandai banyak status sebagai "400/422, OPEN". Frontend dan OpenAPI membutuhkan status yang pasti.
- **Keputusan:** status HTTP mengikuti jenis kesalahan; frontend menentukan perilaku dari `code`, bukan dari status. Nama error code di tabel berikut APPROVED.

  | Status | Arti | Error code |
  |---|---|---|
  | 400 | Bentuk atau format input salah (validasi DTO), termasuk `occurredAt` masa depan dan header `Idempotency-Key` yang hilang | `VALIDATION_ERROR` |
  | 401 | Session tidak ada, kedaluwarsa, atau dicabut | `UNAUTHENTICATED` |
  | 403 | Token CSRF tidak valid | `CSRF_INVALID` |
  | 404 | Resource tidak ada atau bukan milik pengguna | `NOT_FOUND` |
  | 409 | Bentrok dengan data atau keadaan yang sudah ada | `ALREADY_REVERSED`, `IDEMPOTENCY_KEY_REUSED`, `CATEGORY_NAME_TAKEN`, `CONFLICT` |
  | 422 | Input valid, tetapi melanggar business rule | `INSUFFICIENT_BALANCE`, `ACCOUNT_BALANCE_NOT_ZERO`, `ACCOUNT_NOT_ACTIVE`, `CURRENCY_MISMATCH`, `CATEGORY_TYPE_MISMATCH`, `CATEGORY_NOT_AVAILABLE`, `CATEGORY_NOT_HIDEABLE` |
  | 429 | Terlalu banyak request | `RATE_LIMITED` |
  | 500 | Kesalahan tak terduga | `INTERNAL_ERROR` |

  - Semua respons error memakai RFC 9457 Problem Details dengan `code` stabil; `errors` hanya untuk validasi field (400).
  - ~~`EMAIL_NOT_VERIFIED` (403)~~ DEPRECATED: dihapus oleh DEC-055.
- **Konsekuensi:**
  - Respons 422 tidak disimpan untuk replay idempotency (DEC-047, IB-19).
  - Error code baru wajib ditambahkan ke katalog `05-api/api-overview.md` dengan status HTTP sesuai tabel ini.

### DEC-035 — Verifikasi email wajib sebelum login

- **Status:** IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 24 Desember 2026
- **Konteks:** Email adalah satu-satunya jalur pemulihan akun (password reset). Akun dengan email yang salah ketik tidak dapat dipulihkan.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Registrasi | Membuat user dan mengirim email verifikasi; tidak membuat session. Perilaku untuk email yang sudah terdaftar ditetapkan DEC-049 |
  | Login sebelum terverifikasi | `401 UNAUTHENTICATED` yang sama dengan password salah (diubah DEC-055; sebelumnya `403 EMAIL_NOT_VERIFIED`) |
  | Konfirmasi verifikasi | Memerlukan password pendaftaran (ditambahkan DEC-056) |
  | Konfirmasi token | Mengisi `email_verified_at`; tidak auto-login |
  | Kirim ulang | Respons generik dan dibatasi rate limit; token verifikasi lama dinonaktifkan saat token baru dibuat |
  | Password reset akun belum terverifikasi | Diizinkan; menyelesaikan reset juga mengisi `email_verified_at` karena membuktikan kepemilikan email |
  | Masa berlaku token | Verifikasi email 24 jam (ditetapkan DEC-047) |

- **Konsekuensi:**
  - Pengiriman email harus andal sejak fitur Authentication dibangun; DEC-034 (penyedia email) perlu diputuskan sebelumnya. Development memakai mail catcher lokal. Diputuskan 25 Desember 2026: SMTP lewat `nodemailer` dengan Mailpit (DEC-034).
  - Tidak ada daftar fitur terbatas untuk akun belum terverifikasi, karena akun tersebut tidak dapat login.
  - Akun yang didaftarkan dengan email orang lain tidak dapat dipakai; pemilik email dapat mengambil alih lewat password reset.

### DEC-036 — Tooling monorepo, package manager, dan testing

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 24 Desember 2026
- **Implementasi:** sudah: pnpm workspaces tanpa task runner, TypeScript strict, ESLint dan Prettier, Vitest (unit dan integration), Docker Compose PostgreSQL 18 dan Mailpit, Playwright untuk E2E (tahap 2.12, `apps/web/e2e/`, Chromium). CI GitHub Actions sejak tahap 3.0 (DEC-054).
- **Konteks:** Phase 1 membutuhkan keputusan tooling. Prinsip: tool tambahan seminimal mungkin (Project Final Rules §3).
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Package manager | pnpm workspaces; versi dikunci lewat field `packageManager` |
  | Task runner | Tidak ada (tanpa Turborepo/Nx); script pnpm (`pnpm -r`, `--filter`) |
  | TypeScript | Mode `strict`; `tsconfig` dasar bersama di root |
  | Lint dan format | ESLint (typescript-eslint) dan Prettier |
  | Unit dan integration test | Vitest untuk seluruh monorepo; decorator NestJS ditangani transformer bawaan Vitest (Oxc) yang membaca `tsconfig` (amandemen 25 Desember 2026) |
  | Test komponen frontend | Vitest + Testing Library |
  | E2E | Playwright, dipasang saat alur UI pertama selesai |
  | PostgreSQL lokal dan test | Docker Compose dengan `postgres:18`; database `finora_dev` dan `finora_test`; skema test dibangun dengan `prisma migrate reset`/`deploy` (tanpa `db push`, DEC-046) |
  | CI | GitHub Actions dengan service container `postgres:18`: install, lint, typecheck, test unit dan integration, build, cek migration tanpa drift |
  | Git hooks | Tidak dipakai di MVP; CI yang menegakkan |

- **Konsekuensi:**
  - pnpm dipasang terpisah dari Node.js 24.
  - Dukungan decorator NestJS di Vitest diverifikasi di awal Phase 1 (lihat amandemen).
  - Tanpa task runner, build tidak di-cache; task runner dapat ditambahkan kelak bila build menjadi lambat.
- **Amandemen (APPROVED, 25 Desember 2026) — plugin SWC dihapus:**
  - Temuan Phase 1: Vitest 5 berjalan di atas Vite 8 dengan transformer Oxc, yang mendukung legacy decorator dan `emitDecoratorMetadata` dengan membaca `experimentalDecorators` dan `emitDecoratorMetadata` dari `tsconfig.json`.
  - Bukti: test verifikasi `apps/api/test/tooling/decorators.spec.ts` (metadata constructor, dependency injection, request HTTP) lulus tanpa SWC dan gagal ketika `emitDecoratorMetadata` dimatikan.
  - Keputusan: `@swc/core` dan `unplugin-swc` tidak dipakai. Setelan decorator hanya diatur di `tsconfig.json`.
  - Konsekuensi: build produksi tetap memakai `tsc` (`nest build`), sehingga transformer test berbeda dengan compiler produksi; test verifikasi di atas menjaga kesesuaian perilaku decorator. Cache Vitest (`node_modules/.vitest-cache`) tidak kedaluwarsa saat isi `tsconfig` berubah, sehingga perlu dihapus setelah mengubah opsi decorator.

### DEC-047 — Implementation Blueprint

- **Status:** APPROVED, sebagian IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 24 Desember 2026
- **Implementasi:** sudah: IB-01–15 (topologi, session, CSRF, password, token, rate limiting), IB-16–19 (infrastruktur idempotency), IB-20 (struktur), IB-24–28 (batas periode, kontrak, format response, `updatedAt`, saldo historis), IB-29–30 (konfigurasi). IB-21–22 (posting service dan locking, tahap 3.1; amandemen mode lock APPROVED). Belum: IB-23 (financial-calculations, Phase 4).
- **Konteks:** Detail implementasi yang ditunda ke Implementation Blueprint dikumpulkan di `06-development/implementation-blueprint.md` sebagai IB-01 sampai IB-30 dan disetujui sebagai satu paket (Project Final Rules §18 langkah 3).
- **Keputusan (ringkasan; rincian di dokumen blueprint):**
  - **Topologi (IB-01):** same-origin; reverse proxy VPS meneruskan `/api/*` ke `apps/api`; Next.js `rewrites` di development.
  - **Session (IB-02–06):** token acak 32 byte disimpan sebagai SHA-256; cookie `__Host-finora_session` (`HttpOnly`, `Secure`, `SameSite=Lax`); aktivitas diperbarui paling sering tiap 5 menit; change password mencabut session lain; pembersihan lewat script CLI yang dijalankan cron VPS harian.
  - **CSRF (IB-07–09):** signed double-submit token (`finora_csrf` + `X-CSRF-Token`, HMAC dari ID session) dan pemeriksaan `Origin` untuk semua request yang mengubah state; tanpa endpoint token khusus.
  - **Password dan token (IB-10–12):** password 12–128 karakter tanpa aturan komposisi dan tidak sama dengan email; Argon2id memori 19 MiB, iterasi 2, paralelisme 1; token verifikasi 24 jam, token reset 1 jam, sekali pakai, disimpan sebagai SHA-256.
  - **Rate limiting (IB-13–15):** `@nestjs/throttler` in-memory untuk satu proses API; batas awal per endpoint di blueprint; `trust proxy` hanya untuk reverse proxy.
  - **Idempotency (IB-16–19):** `operation` = `CREATE_ACCOUNT`, `CREATE_TRANSACTION`, `CREATE_TRANSFER`; implementasi di `apps/api/src/common/idempotency/`; key 1–255 karakter ASCII terlihat; `request_hash` = SHA-256 canonical JSON dari body tervalidasi; **hanya respons `201` yang disimpan dan di-replay** (menyelesaikan sub-keputusan DEC-033).
  - **Backend (IB-20–24):** struktur folder dan pola modul disetujui; `AccountsPostingService.post(tx, request)`; locking `SELECT ... FOR UPDATE` dalam urutan `id` (mode lock: lihat amandemen APPROVED IB-22 di implementation-blueprint.md); modul baca `financial-calculations` untuk Dashboard dan Reports; fungsi batas periode di `common/time`.
  - **Kontrak (IB-25–28):** `packages/contracts` berisi tipe TypeScript, konstanta enum, dan error code tanpa library validasi runtime; OpenAPI dari `@nestjs/swagger`; format response `{ data }`/`{ data, meta }`, `pageSize` default 25 maksimum 100; respons transaksi memuat `updatedAt`; `GET /accounts/{id}/balance` dipertahankan dengan `type` `CURRENT`/`HISTORICAL`.
  - **Konfigurasi (IB-29–30):** daftar environment variable final; validasi saat startup.
  - **Dependency:** daftar dependency runtime di bagian 10 blueprint.
- **Konsekuensi:**
  - Sub-keputusan DEC-033 tertutup: respons error tidak disimpan; retry setelah error diproses ulang. `idempotency_keys.resource_id` selalu terisi sehingga menjadi `NOT NULL`.
  - Temuan audit m2 dan m3 tertutup.
  - Rate limit harus dipindah ke penyimpanan bersama bila API dijalankan lebih dari satu instance.
  - Kompatibilitas dependency diverifikasi di awal Phase 1.
- **Amandemen IB-14 (APPROVED 25 Desember 2026) — batas rate limit tambahan:**
  - Login juga dibatasi 50 per 15 menit per IP, di samping 5 per 15 menit per email + IP. Tanpa batas ini satu IP dapat mencoba banyak email berbeda (credential stuffing), dan setiap percobaan menjalankan Argon2. Angkanya longgar karena banyak pengguna di Indonesia berbagi satu IP lewat CGNAT operator seluler.
  - Change password dibatasi 5 per 15 menit per pengguna, di samping batas umum 300 per menit, agar pemegang session curian tidak dapat menebak password saat ini dengan cepat.
  - Implementasi: guard `RateLimitGuard` dengan aturan per endpoint di atas penyimpanan in-memory `@nestjs/throttler` (IB-13); `ThrottlerGuard` bawaan tidak dipakai karena menerapkan setiap batas ke semua endpoint.

### DEC-048 — Penyajian dokumen OpenAPI

- **Status:** IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 25 Desember 2026
- **Konteks:** OpenAPI adalah API contract resmi (DEC-018) dan dibangkitkan dari NestJS dengan `@nestjs/swagger` (DEC-047 IB-25). Lokasi dan environment penyajiannya belum ditetapkan.
- **Keputusan:** Swagger UI disajikan di `/api/v1/docs` dan dokumen JSON di `/api/v1/docs/openapi.json`, **hanya bila `NODE_ENV` bukan `production`**. Di produksi kedua path mengembalikan `404`.
- **Alasan:** produksi tidak membuka peta seluruh endpoint kepada publik, sedangkan development dan test tetap dapat memeriksa kontrak.
- **Konsekuensi:**
  - `NODE_ENV` wajib diisi tanpa default (IB-29, IB-30), agar produksi tidak pernah berjalan sebagai development dan tidak menyajikan dokumen OpenAPI secara tidak sengaja.
  - Bila kontrak dibutuhkan di luar development (misalnya untuk review), dokumen diambil dari environment development atau diekspor terpisah; mekanisme ekspor ditetapkan bila dibutuhkan.

### DEC-034 — Pengiriman email

- **Status:** IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 25 Desember 2026
- **Konteks:** Phase 2 membutuhkan email verifikasi (wajib sebelum login, DEC-035) dan password reset. Penyedia produksi bergantung pada domain, VPS, dan biaya yang baru jelas saat deployment.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Protokol dan library | SMTP standar lewat `nodemailer`; tanpa SDK khusus vendor |
  | Development dan test | Container Mailpit di Docker Compose: server SMTP lokal yang menangkap seluruh email dan menampilkannya di UI web; tidak ada email yang benar-benar terkirim |
  | Produksi | Layanan email transaksional apa pun yang mendukung SMTP; dipilih saat persiapan deployment (Phase 5) dan diganti lewat environment variable |
  | Environment variable | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`, `EMAIL_FROM` (melengkapi DEC-047 IB-29) |
  | Waktu pengiriman | Setelah database transaction commit. Kegagalan kirim tidak membatalkan data (akun, token); kegagalan dicatat di log tanpa isi token, dan pengguna memakai endpoint kirim ulang verifikasi (DEC-035) atau meminta reset lagi |
  | Retry | Tanpa antrean dan tanpa retry otomatis di MVP |

- **Alasan:** tidak terkunci ke vendor karena hampir semua penyedia mendukung SMTP; penyedia tidak perlu dipilih sebelum deployment; email dapat diuji tanpa akun eksternal; dependency minimal.
- **Konsekuensi:**
  - Dependency runtime `nodemailer` dan container development Mailpit ditambahkan di Phase 2 bersama modul email.
  - Penyedia produksi menjadi pekerjaan Phase 5; domain pengirim memerlukan SPF, DKIM, dan DMARC agar email tidak masuk spam.
  - Email yang gagal terkirim tidak di-retry otomatis; antrean dapat ditambahkan kelak bila volume membutuhkan (Redis tetap bukan dependency wajib MVP).

### DEC-049 — Registrasi tanpa membocorkan email terdaftar

- **Status:** IMPLEMENTED (25 Desember 2026)
- **Tanggal:** 25 Desember 2026
- **Konteks:** Kontrak sebelumnya mengembalikan `201` untuk email baru dan `409 CONFLICT` untuk email terdaftar, sehingga siapa pun dapat memeriksa apakah suatu email memakai FINORA (user enumeration). Untuk aplikasi keuangan pribadi, fakta tersebut sudah merupakan informasi pribadi dan dapat dipakai untuk phishing atau credential stuffing yang tertarget. Endpoint `forgot` dan `resend` sudah dirancang tidak membocorkannya; registrasi menjadi satu-satunya celah.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Respons | Selalu `204 No Content` (sebelumnya `201` dengan objek user, atau `409 CONFLICT`) |
  | Email belum terdaftar | Membuat user dan mengirim email verifikasi (DEC-035) |
  | Email sudah terdaftar (terverifikasi maupun belum) | Tidak membuat user baru; `displayName` dan `password` yang dikirim diabaikan; pemilik email menerima email pemberitahuan berisi tautan login dan reset password |
  | Validasi input | Tetap `400 VALIDATION_ERROR` (hanya bentuk input) |
  | Waktu respons | Password selalu di-hash Argon2id dan satu email selalu dikirim di kedua jalur, agar lama respons tidak membedakannya |
  | Pendaftaran bersamaan dengan email sama | Konflik unique diperlakukan sebagai email terdaftar; tetap `204` |
  | Rate limit | 5 per jam per IP (IB-14) ditambah 3 per jam per email, agar pemberitahuan tidak dapat dipakai membanjiri kotak masuk seseorang |

- **Alasan akun belum terverifikasi juga hanya menerima pemberitahuan:** bila orang lain lebih dulu mendaftar memakai email korban dengan password miliknya, mengirim tautan verifikasi kepada korban akan membuat akun itu terverifikasi dengan password penyerang. Pemberitahuan mengarahkan pemilik email ke password reset, yang mengganti password, mencabut seluruh session, dan mengisi `email_verified_at` (DEC-035).
- **Konsekuensi:**
  - Mengubah kontrak `POST /auth/register` (DEC-027): `409 CONFLICT` tidak lagi dipakai registrasi; code `CONFLICT` tetap tersedia untuk konflik keunikan lain.
  - Satu template email tambahan (pemberitahuan akun sudah ada).
  - Pengguna yang lupa pernah mendaftar baru mengetahuinya dari email, bukan dari layar. Halaman "Cek email Anda" setelah registrasi tetap sama, sehingga wireframe tidak berubah.

### DEC-050 — Rencana dan rincian implementasi Phase 2 (Authentication)

- **Status:** IMPLEMENTED (26 Desember 2026)
- **Tanggal:** 25 Desember 2026
- **Implementasi:** sudah: backend Authentication tahap 2.1–2.7; UI auth tahap 2.8–2.12 menyusul lewat DEC-052.
- **Konteks:** Phase 2 siap dimulai setelah DEC-034 dan DEC-049. Beberapa rincian belum ditetapkan dokumen mana pun.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Cakupan | Backend Authentication lebih dulu. Halaman UI auth dikerjakan setelahnya, didahului keputusan library styling frontend |
  | Urutan | 2.1 email (Mailpit, SMTP, tiga template: verifikasi, reset password, pemberitahuan akun sudah ada); 2.2 registrasi dan verifikasi; 2.3 session (login, guard, `me`, logout, daftar dan pencabutan); 2.4 CSRF; 2.5 forgot, reset, dan change password; 2.6 rate limiting; 2.7 CLI pembersihan, kontrak, OpenAPI, dan penyelarasan dokumen. Setiap tahap diverifikasi dan di-commit terpisah |
  | Batas panjang field | `displayName` 1–100 karakter setelah `trim`; email maksimal 254 karakter (RFC 5321); password 12–128 karakter (IB-10) |
  | Tautan di email | Token dibawa di fragment: `{WEB_ORIGIN}/verify-email#token=…` dan `{WEB_ORIGIN}/reset-password#token=…`. Fragment tidak dikirim browser ke server, sehingga token tidak tercatat di log server atau proxy dan tidak bocor lewat header `Referer` |
  | Objek user di respons | Satu bentuk untuk `login` dan `me`: `id`, `email`, `displayName`, `isEmailVerified`, `timezone`, `createdAt` |
  | Login email tidak terdaftar | Tetap menjalankan verifikasi Argon2 terhadap hash palsu agar waktu respons tidak membocorkan keberadaan email |

- **Konsekuensi:** halaman web `verify-email` dan `reset-password` membaca token dari fragment lalu mengirimnya di body request `confirm`/`reset`.
- **Amandemen (APPROVED, 26 Desember 2026):** `displayName`, `name` rekening, dan `name` kategori (sejak tahap 3.3) adalah teks satu baris: karakter kontrol (Unicode Cc, termasuk NUL, tab, dan baris baru) serta U+2028/U+2029 ditolak dengan `400 VALIDATION_ERROR`, bukan dibersihkan diam-diam. Pengguna yang menempel teks berisi tab harus menghapusnya sendiri. Email login berisi karakter tersebut juga ditolak `400`. Aturan untuk nama ini diperluas oleh amandemen berikutnya.
- **Amandemen (APPROVED, 26 Desember 2026, tahap 3.3):** ketiga nama tersebut juga menolak emoji dan karakter tak terlihat (Unicode Cf, termasuk zero-width space), agar tidak ada nama yang tampak kosong atau kembar karenanya. `©`, `®`, dan `™` tetap boleh. Huruf yang hanya mirip (misalnya Latin dan Sirilik) tidak diperiksa. Email login tetap hanya menolak karakter kontrol. Pola bersama: `NAME_PATTERN` di `packages/contracts`.

### DEC-051 — Library styling dan komponen frontend

- **Status:** IMPLEMENTED (25 Desember 2026, tahap 2.8)
- **Tanggal:** 25 Desember 2026
- **Konteks:** DEC-050 mensyaratkan keputusan library styling sebelum halaman UI auth dibuat. `apps/web` belum memakai library styling apa pun. Token desain sebagian sudah APPROVED (DEC-005, DEC-020), sebagian masih OPEN.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Styling | Tailwind CSS v4 (utility class). Token desain ditulis sekali sebagai CSS variable di `@theme`, di `apps/web/src/styles/` |
  | Komponen | shadcn/ui: kode komponen disalin ke `apps/web/src/components/ui/` lewat CLI shadcn dan menjadi kode milik proyek, bukan paket komponen yang diperbarui otomatis |
  | Primitive aksesibilitas | Radix, yang dipakai komponen shadcn/ui (fokus, keyboard, ARIA) |
  | Dependency | `tailwindcss` dan `@tailwindcss/postcss`, serta dependency yang dibawa komponen shadcn/ui (`class-variance-authority`, `cn` sebagai pengganti `clsx` + `tailwind-merge`, paket Radix, ikon `lucide-react`). Komponen ditambahkan hanya bila dipakai halaman |
  | Tema | Warna brand DEC-005 dan token DEC-020 dipetakan ke CSS variable shadcn/ui. Palet bawaan shadcn/ui tidak dipakai untuk warna yang masih OPEN di DEC-020 |
  | Dark mode | Varian `dark` Tailwind yang dikendalikan atribut atau class di `<html>` |
  | Radius | Mengikuti DEC-020: input dan button 8px, card 12px, container besar 16px |

- **Alasan:** komponen interaktif yang aksesibel dan lengkap state-nya tersedia sejak awal, sedangkan kodenya tetap berada di repository sehingga dapat disesuaikan dengan design system FINORA.
- **Konsekuensi:**
  - Token DEC-020 yang masih OPEN (warna semantik dan netral, skala tipografi, shadow, breakpoint) wajib diputuskan sebelum komponen pertama dipasang, agar nilai bawaan shadcn/ui tidak menjadi keputusan diam-diam.
  - Komponen salinan dirawat sendiri; pembaruan shadcn/ui tidak masuk otomatis.
  - Kompatibilitas dengan Next.js 16, React 19, Tailwind v4, dan ESLint 10 diverifikasi saat pemasangan.
  - Dependency frontend bertambah sejak UI pertama; setiap dependency baru tetap harus berasal dari komponen yang benar-benar dipakai.
- **Catatan implementasi (tahap 2.8, 25 Desember 2026):** CLI shadcn 4.24 memasang `cn` (pengganti resmi `clsx` + `tailwind-merge` dari tim shadcn, tanpa dependency) dan paket gabungan `radix-ui`; gaya `radix-nova`. `shadcn` (untuk `shadcn/tailwind.css`) dan `tw-animate-css` hanya CSS yang diproses saat build, sehingga dipasang sebagai devDependency. Font bawaan preset (Geist) diganti Inter, palet bawaan diganti token DEC-020, dan hover tombol utama memakai `action-hover` alih-alih opacity.

### DEC-052 — Rencana UI Authentication (Phase 2 lanjutan)

- **Status:** IMPLEMENTED (26 Desember 2026)
- **Tanggal:** 25 Desember 2026
- **Konteks:** Backend Authentication selesai (DEC-050 tahap 2.1–2.7), library styling dan token sudah diputuskan (DEC-051, DEC-020). Halaman UI auth membutuhkan urutan kerja dan beberapa keputusan arsitektur frontend.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Urutan | 2.8 fondasi UI (Tailwind v4, shadcn/ui, token light dan dark, Inter lewat `next/font`, komponen dasar); 2.9 API client `apps/web/src/lib/api.ts` berbasis `packages/contracts` (cookie, header CSRF otomatis, Problem Details menjadi error bertipe); 2.10 halaman auth (login termasuk alur belum terverifikasi, registrasi dan "Cek email Anda", `verify-email`, lupa dan reset password); 2.11 area login (layout terlindungi, app shell minimal, logout, ganti password, daftar dan pencabutan session); 2.12 E2E Playwright (registrasi → Mailpit → verifikasi → login → logout). Setiap tahap diverifikasi dan di-commit terpisah |
  | Form dan data fetching | Tanpa library: form native dan state React; error field diambil dari `errors` server. Library dipertimbangkan bila form finansial Phase 3 membutuhkannya |
  | Proteksi halaman | Di server: layout area login memanggil `GET /auth/me` ke `API_INTERNAL_URL` dengan meneruskan cookie; `401` → redirect ke `/login`. Sumber kebenaran session tetap backend |
  | Tema | Mengikuti `prefers-color-scheme` sampai preferensi tema Settings (Optional MVP) dibuat; belum ada tombol ganti tema |
  | Lokasi fitur akun | Ganti password dan daftar session di `/settings/security` sebagai bagian Authentication (Core MVP); halaman Settings lain tetap Optional MVP |

- **Konsekuensi:**
  - Tidak ada dependency form atau data fetching di Phase 2.
  - `apps/web` di server membutuhkan `API_INTERNAL_URL` (IB-29) untuk proteksi halaman, tidak hanya untuk `rewrites` development.
- **Amandemen (26 Desember 2026, disetujui pengguna):**
  - App shell 2.11 minimal: top bar berisi logo, menu Beranda dan Keamanan akun, nama pengguna, dan tombol Keluar. Sidebar collapsible beserta drawer di bawah 1024px dibuat di Phase 3 saat menu domain pertama muncul.
  - `/` menjadi beranda sementara di area login sampai Dashboard dibuat (Phase 4).
  - Pemeriksaan session tidak hanya di layout: layout Next.js tidak dirender ulang saat navigasi di klien, sehingga `getCurrentUser()` (di-cache per render) dipanggil di layout dan di setiap halaman terlindungi. Session `401` dari API pada aksi di klien juga mengarahkan ke `/login`.
- **Implementasi:** sudah: 2.8 fondasi UI, 2.9 API client (`apps/web/src/lib/api.ts` dan `auth-api.ts`; `apps/web` memakai `@finora/contracts` sebagai paket workspace), 2.10 halaman auth (`apps/web/src/app/(auth)/`, komponen di `src/features/auth/`; teks error mengikuti DEC-053), 2.11 area login (`apps/web/src/app/(app)/`, `src/lib/server/current-user.ts`, `src/features/app-shell/` dan `src/features/account-security/`), 2.12 E2E Playwright (`apps/web/e2e/auth.spec.ts`: registrasi → Mailpit → verifikasi → login → keamanan akun → logout).

### DEC-053 — Sumber teks error di UI

- **Status:** IMPLEMENTED (26 Desember 2026, halaman Authentication tahap 2.10)
- **Tanggal:** 26 Desember 2026
- **Konteks:** Pesan `detail` dan `errors` dari API berbahasa Inggris (bawaan class-validator dan `ApiException`), sedangkan UI FINORA berbahasa Indonesia. Perlu ditetapkan dari mana teks error yang dilihat pengguna berasal.
- **Keputusan:**
  - Teks error di UI ditentukan oleh `apps/web` dari `code` dan nama field pada `errors`. Pesan dari API hanya untuk developer dan tidak ditampilkan ke pengguna.
  - Setiap field memiliki satu pesan server yang mencakup semua aturan server untuk field tersebut; validasi cepat di klien memberi pesan yang lebih spesifik.
  - Batas field yang dipakai kedua sisi (panjang email, password, nama tampilan) berada di `packages/contracts` dan dipakai DTO API serta validasi form, sehingga hanya ada satu sumber angka.
  - Error field yang tidak dikenal form tidak dibuang diam-diam, tetapi ditampilkan sebagai pesan umum.
- **Alternatif:** pesan bahasa Indonesia di DTO dan service API, lalu ditampilkan apa adanya. Ditolak karena teks UI bercampur di API dan menyulitkan bahasa lain atau klien mobile Post-MVP.
- **Konsekuensi:** menambah aturan pada DEC-052 ("error field diambil dari `errors` server"): yang diambil adalah nama field-nya, bukan teksnya. Pesan API tidak perlu diterjemahkan.

### DEC-055 — Authentication memakai `@nestjs/authentication`

- **Status:** IMPLEMENTED (27 Desember 2026)
- **Tanggal:** 27 Desember 2026
- **Konteks:** Modul Authentication ditulis sendiri, sehingga setiap celah pada session dan token harus ditemukan dan ditutup sendiri. Security review 27 Desember 2026 menemukan, antara lain: email terdaftar dapat ditebak lewat registrasi lalu login; login bersamaan dengan penggantian password dapat menyisakan session; tautan reset tetap berlaku setelah ganti password; dan request dari situs lain menghabiskan kuota rate limit.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Library | `@nestjs/authentication` versi terkunci 1.1.0 |
  | Dipegang library | Pembuatan, validasi, dan pencabutan session; guard global; token verifikasi email dan reset password |
  | Tetap kode FINORA | Registrasi, login, ganti password, rate limit, token CSRF dan pemeriksaan `Origin`, store PostgreSQL, hash Argon2id, pengiriman email, daftar session |
  | Login belum terverifikasi | `401 UNAUTHENTICATED` yang sama dengan password salah (mengubah DEC-035); error code `EMAIL_NOT_VERIFIED` dihapus; halaman login menawarkan kirim ulang verifikasi setelah login gagal |
  | Reset password | Token dipakai di langkah terpisah. Hash baru, `email_verified_at`, dan pencabutan session tetap satu database transaction. Bila penyimpanan gagal, session sudah tercabut dengan password lama tetap berlaku, dan tautan dapat dicoba lagi |
  | Registrasi | User dan token verifikasi dibuat di langkah terpisah; bila pembuatan token gagal, pengguna memakai kirim ulang verifikasi |
  | Tabel `auth_tokens` | Ditambah `email` dan `fingerprint`, `used_at` dihapus. Token yang dipakai atau digantikan token baru langsung dihapus. Migration membuang token yang ada |
  | Tabel `sessions` | Tidak berubah. ID session di library (SHA-256 token) disimpan di `token_hash`; API tetap memakai UUID v7 |
  | Perbaikan temuan | Login membaca ulang hash password dengan lock setelah membuat session; ganti password mengunci baris user dan memeriksa ulang; login mencabut session lama browser yang sama; urutan guard: `Origin`, session, CSRF, rate limit |
  | Email | Disimpan dan dicari dalam bentuk Unicode NFC, sama dengan library; migration menormalisasi data lama |
  | Reset bersamaan | Password baru hanya disimpan bila hash lama masih sama dengan yang diperiksa tautan |

- **Alternatif:** memperbaiki kode sendiri tanpa library (rekomendasi awal; ditolak pengguna karena setiap celah harus ditutup sendiri); Better Auth (membawa tabel, endpoint, dan konvensi sendiri, integrasi NestJS dari komunitas).
- **Konsekuensi:**
  - Celah di bagian library ditambal pembuatnya, tetapi celah di kode sambungan dan konfigurasi tetap tanggung jawab FINORA.
  - Library masih baru (terbit pertama September 2026). Setiap update perlu dibaca changelog-nya dan seluruh test authentication dijalankan ulang.
  - Contract test store bawaan library dijalankan lewat adapter test, karena FINORA memakai ID pengguna UUID dan tidak menyimpan `mfa` maupun metadata selain user agent. MFA kelak membutuhkan kolom tambahan.

### DEC-056 — Password diminta saat konfirmasi verifikasi email

- **Status:** IMPLEMENTED (27 Desember 2026)
- **Tanggal:** 27 Desember 2026
- **Konteks:** Siapa pun dapat mendaftarkan email orang lain dengan password miliknya. Bila pemilik email mengklik tautan verifikasi, akun aktif dan pendaftar dapat login.
- **Keputusan:**

  | Aspek | Keputusan |
  |---|---|
  | Konfirmasi | `POST /auth/email-verification/confirm` menerima `token` dan `password`; tetap `204` tanpa session |
  | Password salah | `400 VALIDATION_ERROR` pada `errors.password`; tautan tidak hangus |
  | Rate limit | 5 percobaan per 15 menit per token (menambah IB-14) |
  | Halaman verifikasi | Tidak lagi konfirmasi otomatis; meminta password dan menautkan "Lupa password" |
  | Pemilik email yang tidak mendaftar | Memakai lupa password, yang mengganti password dan memverifikasi email (DEC-035) |

- **Alternatif:** mempertahankan konfirmasi otomatis dan mengandalkan teks "abaikan email ini". Ditolak karena satu klik cukup untuk mengaktifkan akun buatan orang lain.
- **Konsekuensi:** pengguna mengetik password sekali lagi; tautan yang sudah terkirim tetap berlaku tetapi meminta password; pemindai tautan email tidak lagi dapat memakai token.

---

## Bagian 2 — Keputusan OPEN

Entri berikut belum diputuskan. Dokumen lain wajib merujuk nomor DEC terkait dan tidak menetapkan jawabannya sendiri. Rekomendasi tim berstatus PROPOSED.

### DEC-039 — Model bisnis dan metrik produk

- **Status:** OPEN
- **Pertanyaan:** Model bisnis dan metrik keberhasilan produk (sisa dari DEC-021).

### DEC-054 — Rencana dan rincian implementasi Phase 3 (Core finance)

- **Status:** APPROVED (26 Desember 2026)
- **Tanggal:** 26 Desember 2026
- **Konteks:** Roadmap Phase 3 baru memuat urutan fondasi backend (DEC-023) tanpa pemecahan per tahap. Phase 2 dikerjakan per tahap yang diverifikasi dan di-commit terpisah (DEC-050). Phase 3 menyentuh integritas saldo, sehingga urutan dan batas tiap tahap perlu disepakati sebelum coding.
- **Usulan:**

  | Tahap | Cakupan |
  |---|---|
  | 3.1 | Accounts posting service (`AccountsPostingService.post`, DEC-047): ledger entry, update saldo atomik, locking berurutan `id` (`FOR NO KEY UPDATE`, amandemen APPROVED IB-22), validasi ownership, rekening aktif (`ACCOUNT_NOT_ACTIVE`, P-19), currency, dan saldo tidak negatif, kecocokan sumber (DEC-043), rekonsiliasi dan invariant query (P-17). Belum ada endpoint. Test: atomicity, concurrency, tidak ada jalur tulis saldo lain |
  | 3.2 | Accounts API: buat rekening dengan opening balance (idempotency, DEC-033), daftar (pagination pertama, DEC-029), detail, ubah nama, soft delete bersaldo nol (`ACCOUNT_BALANCE_NOT_ZERO`, DEC-032). Kontrak dan OpenAPI |
  | 3.3 | Categories API: daftar system + user, buat, ubah, soft delete, sembunyikan system category kecuali "Lainnya" (P-11, P-12, DEC-040) |
  | 3.4 | Transactions API: income dan expense dengan kategori wajib, idempotency, ringkasan referensi (P-18), daftar dengan filter dan pagination, detail |
  | 3.5 | Transfer API: satu entity, dua ledger entry dalam satu database transaction, idempotency, lock berurutan |
  | 3.6 | Reversal transaksi dan transfer: alasan wajib, satu kali per sumber (constraint database), atomik dua sisi, ditolak bila rekening soft-deleted |
  | 3.7 | Integration test integritas menyeluruh: invariant query setelah setiap skenario, ownership isolation seluruh endpoint, penyelarasan dokumen dan OpenAPI |
  | 3.8 | UI: sidebar collapsible dan drawer di bawah 1024px (amandemen DEC-052), halaman Accounts dan Categories |
  | 3.9 | UI: halaman Transactions dan Transfers (form, daftar, reversal) |
  | 3.10 | E2E Playwright alur finansial inti |

- **Alasan:** posting service lebih dulu agar Transactions dan Transfer tidak membangun mekanisme saldo sendiri (DEC-023); backend selesai sebelum UI seperti Phase 2; satu tahap satu commit terverifikasi.
- **Keputusan pengguna (26 Desember 2026):**
  1. Backend (3.1–3.7) dikerjakan lebih dulu, UI sesudahnya.
  2. CI GitHub Actions dikerjakan sebelum tahap 3.1 sebagai tahap 3.0 (menyelesaikan baris "CI GitHub Actions" Phase 1).
  3. Library form: belum diputuskan; tetap form native (DEC-052) dan ditinjau di tahap 3.8 (lihat keputusan tahap 3.8).
- **Keputusan tahap 3.3 (APPROVED, 26 Desember 2026):**
  1. `GET /categories` tanpa pagination: pemilih kategori membutuhkan semua data. Pengecualian dari aturan page-based pagination; jumlah kategori pengguna tidak dibatasi.
  2. Operasi yang tidak berlaku untuk jenis kategorinya (mengubah atau menghapus system category, menyembunyikan kategori pengguna) → `404 NOT_FOUND`; tidak ada error code baru.
  3. `type` kategori tidak dapat diubah setelah dibuat.
  4. `name` kategori mengikuti aturan nama rekening: 1–100 karakter setelah `trim`, tanpa karakter kontrol (amandemen DEC-050).
  5. `icon` ditunda ke tahap 3.8. Ikon dipilih dari daftar yang disediakan aplikasi (ikon `lucide-react`); API hanya menerima nama ikon dari daftar tersebut, tanpa upload gambar.
- **Keputusan tahap 3.4 (APPROVED, 26 Desember 2026):**
  1. `PATCH /transactions/{id}` dikerjakan di tahap 3.4 (sebelumnya tidak tercantum di tahap mana pun).
  2. `note` opsional, maksimal 500 karakter, boleh beberapa baris, tanpa emoji seperti aturan nama. Pola: `NOTE_PATTERN` di `packages/contracts`.
  3. Filter daftar transaksi menerima rekening dan kategori yang sudah dihapus atau disembunyikan.
  4. `note` tetap dapat diedit walau kategori transaksi sudah dihapus atau disembunyikan, selama kategorinya tidak diganti.
- **Keputusan tahap 3.5 (APPROVED, 27 Desember 2026):**
  1. Transfer dengan rekening asal sama dengan tujuan → `400 VALIDATION_ERROR` pada `toAccountId`; tidak ada error code baru.
  2. `note` transfer mengikuti aturan `note` transaksi.
  3. `GET /transfers` tanpa filter.
  4. Transfer tidak dapat diedit, termasuk `note`; koreksi lewat reversal lalu transfer baru.
- **Keputusan tahap 3.6 (APPROVED, 27 Desember 2026):**
  1. `reason` mengikuti aturan karakter dan panjang `note` (1–500 karakter setelah `trim`), dan wajib diisi.
  2. Response `201` reversal berisi `id`, `reason`, dan `createdAt`, sama dengan field `reversal` pada transaksi dan transfer.
- **Keputusan tahap 3.8 (APPROVED, 27 Desember 2026):**
  1. `GET /accounts` menyertakan total saldo rekening aktif per currency di `meta.totals`, dihitung di database dan mencakup semua halaman. Frontend tidak menjumlahkan uang; Dashboard (Phase 4) harus memakai perhitungan yang sama.
  2. Library form: React Hook Form, dipakai form Accounts dan Categories dan form finansial berikutnya. Form authentication tetap form native.
- **Implementasi (tahap 3.8):** sudah: app shell dengan sidebar yang dapat diciutkan dan drawer di bawah 1024px (keadaan ciut disimpan di cookie `finora_sidebar`), halaman Rekening dan detailnya, halaman Kategori di `/transactions/categories`, ikon kategori (daftar `CATEGORY_ICONS` di `packages/contracts`; system category memakai ikon menurut `systemKey` di frontend). Menu hanya memuat halaman yang sudah ada.
- **Keputusan tahap 3.9 (APPROVED, 27 Desember 2026):**
  1. Koreksi dari UI memakai dua request yang sudah ada (reversal, lalu entri pengganti); tidak ada endpoint khusus. Konsekuensi: bila pembuatan pengganti gagal, reversal tetap tercatat, sehingga UI menyatakannya dengan jelas dan menyimpan isian agar dapat dicoba ulang.
- **Implementasi (tahap 3.9):** sudah: daftar, pencarian, filter, tambah, detail, ubah kategori/catatan, koreksi, dan pembatalan transaksi; daftar, tambah, detail, koreksi, dan pembatalan transfer. Transaksi dan transfer tampil di halaman terpisah (`/transactions` dan `/transactions/transfers`), bersama tab Kategori. Isian koreksi disimpan di `sessionStorage` (per tab) sampai pengganti tersimpan.
- **Implementasi (tahap 3.10):** sudah: `apps/web/e2e/finance.spec.ts` menguji rekening, transaksi, transfer, koreksi (termasuk pengganti yang gagal), pembatalan, penghapusan rekening, isolasi antar pengguna, dan lebar 360px, dengan saldo diperiksa setelah operasi yang menggerakkan uang.
- **Konsekuensi:** roadmap Phase 3 memuat tabel tahap seperti Phase 2.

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
