# FINORA — Implementation Blueprint

## Tujuan dan ruang lingkup

Dokumen ini menetapkan detail implementasi yang oleh dokumen lain ditunda ke "Implementation Blueprint". Isinya adalah langkah 3 Project Final Rules §18 dan input langsung untuk Phase 1 dan Phase 2.

- Setiap item diberi kode `IB-xx`. Seluruh item disetujui sebagai satu paket pada 24 Desember 2026 dan dicatat di ADR sebagai DEC-047.
- Dokumen ini tidak mengubah keputusan APPROVED. Bila ada item yang berbeda dengan usulan sebelumnya, perbedaannya disebut eksplisit.
- Pengiriman email tidak dibahas di sini; diputuskan terpisah di DEC-034 (SMTP lewat `nodemailer`).

Status dokumen: **APPROVED (DEC-047)**.

## 1. Topologi request

| Kode | Keputusan |
|---|---|
| IB-01 | **Same-origin.** Browser hanya berbicara dengan satu origin. Di produksi, reverse proxy di VPS (yang juga menangani TLS) meneruskan `/api/*` ke `apps/api` dan path lain ke `apps/web`. Di development, Next.js `rewrites` meneruskan `/api/v1/*` ke `apps/api`. Pilihan software reverse proxy ditetapkan saat persiapan deployment. Proxy hanya meneruskan request dan tidak berisi business logic |

Alasan: cookie session bisa host-only dan `SameSite=Lax` tanpa konfigurasi CORS lintas origin.

## 2. Session dan cookie

| Kode | Keputusan |
|---|---|
| IB-02 | Token session = 32 byte acak (`crypto.randomBytes`), dikirim sebagai base64url di cookie. Database menyimpan SHA-256 dari token (`sessions.token_hash`); pencarian session memakai hash tersebut **DEC-055:** token dibuat dan di-hash oleh `@nestjs/authentication`. |
| IB-03 | Cookie: nama `__Host-finora_session` di produksi (`Secure`, `Path=/`, tanpa `Domain`); `finora_session` di development. Atribut `HttpOnly`, `SameSite=Lax`, `Path=/`. Masa berlaku cookie = `absolute_expires_at` |
| IB-04 | `last_activity_at` dan `idle_expires_at` diperbarui paling sering sekali per 5 menit per session, untuk mengurangi penulisan database. `idle_expires_at` = `min(last_activity_at + 7 hari, absolute_expires_at)` |
| IB-05 | Change password mencabut **seluruh session lain** pengguna dan mempertahankan session saat ini (menjawab pertanyaan terbuka di `api-endpoints.md`) |
| IB-06 | Pembersihan session dan token yang kedaluwarsa, dicabut, atau sudah dipakai: script CLI `apps/api` yang dijalankan cron VPS harian. Tanpa scheduler di dalam proses aplikasi Sejak DEC-055, token yang sudah dipakai atau digantikan langsung dihapus saat itu juga. |

## 3. CSRF

| Kode | Keputusan |
|---|---|
| IB-07 | **Signed double-submit token** untuk request yang mengubah state (`POST`, `PUT`, `PATCH`, `DELETE`) dari pengguna yang sudah login. Saat login, server mengirim cookie `finora_csrf` (tanpa `HttpOnly`) berisi HMAC-SHA256 dari ID session dengan kunci `CSRF_SECRET`. Klien mengirim nilai yang sama di header `X-CSRF-Token`. Server menghitung ulang HMAC dari session aktif dan membandingkan dengan perbandingan waktu-konstan. Gagal → `403 CSRF_INVALID` |
| IB-08 | **Pemeriksaan `Origin`** untuk semua request yang mengubah state, termasuk endpoint tanpa session (register, login, verifikasi email, lupa dan reset password). `Origin` harus sama dengan `WEB_ORIGIN`; bila tidak ada atau berbeda → `403 CSRF_INVALID` Pemeriksaan ini berjalan sebelum session dan rate limit (DEC-055). |
| IB-09 | Tidak ada endpoint khusus untuk mengambil token CSRF: token tersedia di cookie `finora_csrf` sejak login (menjawab catatan di `api-endpoints.md`) |

Tanpa dependency tambahan; memakai `crypto` bawaan Node.js.

## 4. Password dan token

| Kode | Keputusan |
|---|---|
| IB-10 | Kebijakan password: panjang 12–128 karakter, tanpa aturan komposisi (huruf besar, angka, simbol), dan tidak boleh sama dengan email. Panjang lebih efektif daripada aturan komposisi |
| IB-11 | Argon2id dengan parameter minimum OWASP: memori 19 MiB (19456 KiB), iterasi 2, paralelisme 1. Parameter dicatat di kode dan diukur ulang di VPS; hash lama tetap dapat diverifikasi bila parameter dinaikkan |
| IB-12 | Token verifikasi email dan password reset: 32 byte acak, disimpan sebagai SHA-256 (`auth_tokens.token_hash`), sekali pakai. Masa berlaku: verifikasi email **24 jam**, password reset **1 jam**. Membuat token baru menonaktifkan token lain dengan `purpose` yang sama (DEC-035) **DEC-055:** token lain tersebut dihapus, bukan dibuat kedaluwarsa. |

## 5. Rate limiting

| Kode | Keputusan |
|---|---|
| IB-13 | `@nestjs/throttler` dengan penyimpanan **in-memory** di proses `apps/api`. Valid karena MVP berjalan sebagai satu proses API di satu VPS. Konsekuensi: hitungan direset saat restart, dan harus dipindah ke penyimpanan bersama bila API dijalankan lebih dari satu instance |
| IB-14 | Batas awal: login 5 percobaan per 15 menit per kombinasi email + IP; registrasi 5 per jam per IP dan 3 per jam per email (ditambahkan DEC-049); lupa password dan kirim ulang verifikasi 3 per jam per email dan 10 per jam per IP; endpoint terautentikasi 300 per menit per pengguna. Melebihi batas → `429 RATE_LIMITED`. **Amandemen (APPROVED 25 Desember 2026):** login juga 50 per 15 menit per IP, dan change password 5 per 15 menit per pengguna **DEC-056:** konfirmasi verifikasi email 5 per 15 menit per token. |
| IB-15 | `apps/api` mempercayai header IP dari reverse proxy (`trust proxy` hanya untuk proxy tersebut), agar rate limit memakai IP klien yang sebenarnya |

**Catatan amandemen IB-14.** Batas login per email + IP tidak mencegah satu IP mencoba banyak email berbeda (credential stuffing), dan setiap percobaan menjalankan Argon2. Batas per IP sengaja longgar karena banyak pengguna di Indonesia berbagi satu IP lewat CGNAT operator seluler. Change password sebelumnya hanya terkena batas umum 300 per menit, sehingga pemegang session curian dapat menebak password saat ini dengan cepat.

## 6. Idempotency (sisa DEC-033)

| Kode | Keputusan |
|---|---|
| IB-16 | Nilai `idempotency_keys.operation`: `CREATE_ACCOUNT`, `CREATE_TRANSACTION`, `CREATE_TRANSFER`. Implementasi di `apps/api/src/common/idempotency/` sebagai infrastruktur bersama (bukan modul domain) |
| IB-17 | Format key: 1–255 karakter ASCII yang terlihat (`^[\x21-\x7E]{1,255}$`). Frontend membuat key dengan `crypto.randomUUID()` satu kali per pengiriman form, dan memakai key yang sama untuk retry form tersebut |
| IB-18 | `request_hash` = SHA-256 hex dari JSON body yang sudah lolos validasi DTO, diserialisasi dengan urutan key terurut (canonical JSON) |
| IB-19 | **Sub-keputusan DEC-033: hanya respons sukses (`201`) yang disimpan dan di-replay.** Respons error, termasuk `422`, tidak disimpan; retry dengan key yang sama setelah error akan diproses ulang |

**Catatan IB-19.** Keputusan ini berbeda dengan rekomendasi sebelumnya yang tercatat PROPOSED di DEC-033 ("simpan hasil yang sudah mencapai keputusan final"). Alasan perubahan:
- Error bisnis seperti `INSUFFICIENT_BALANCE` terjadi di dalam database transaction yang kemudian di-rollback. Menyimpan respons error membutuhkan database transaction kedua setelah rollback, dan itu menambah jalur gagal baru.
- Memproses ulang setelah error aman: request yang ditolak tidak mengubah data apa pun, dan bila kondisinya sudah berubah (misalnya saldo sudah ditambah), pengguna memang ingin operasinya berhasil.
- Duplikasi tetap dicegah, karena hanya hasil sukses yang dapat terduplikasi dan hasil sukses selalu disimpan.

## 7. Struktur backend

| Kode | Keputusan |
|---|---|
| IB-20 | Struktur `apps/api` dan `apps/web` di `03-architecture/folder-structure.md` disetujui. Setiap modul berisi controller (HTTP saja), service (business rules), repository (persistence), dan dto (request dan response terpisah) |
| IB-21 | Accounts posting service: `AccountsPostingService.post(tx: Prisma.TransactionClient, request: PostingRequest)`. `PostingRequest` berisi `userId` dan daftar entry (`accountId`, `entryType`, `sourceType`, `direction`, `amount: Prisma.Decimal`, `currencyCode`, FK sumber, `effectiveAt`). Service mengunci rekening dengan `SELECT ... FOR UPDATE` dalam urutan `id` (mode lock: amandemen APPROVED pada IB-22), memeriksa `deleted_at`, currency, kecocokan sumber, dan saldo, lalu menulis entry dan memperbarui `accounts.balance` (DEC-023, DEC-043) |
| IB-22 | Locking memakai `SELECT ... FOR UPDATE`, bukan atomic conditional update. Satu operasi bisa menyentuh dua rekening dan harus memeriksa `deleted_at` serta saldo di bawah lock yang sama, sehingga pola kunci-lalu-periksa lebih sederhana dan seragam. **Amandemen APPROVED (26 Desember 2026, disetujui pengguna; temuan integration test tahap 3.1):** mode lock diganti dari `FOR UPDATE` menjadi `FOR NO KEY UPDATE`. Menyisipkan baris `transactions`, `transfers`, atau `ledger_entries` mengambil lock `FOR KEY SHARE` pada baris rekening lewat foreign key, dan lock itu bentrok dengan `FOR UPDATE`. Dua operasi bersamaan yang sama-sama menyisipkan baris sumber lebih dulu lalu memanggil posting service saling menunggu dan PostgreSQL membatalkan salah satunya (`40P01 deadlock detected`; terbukti pada pengeluaran bersamaan dan transfer silang A↔B). `FOR NO KEY UPDATE` tidak bentrok dengan `FOR KEY SHARE` tetapi tetap bentrok dengan dirinya sendiri, sehingga posting, soft delete, dan transfer bersamaan tetap diserialisasi; pembaruan `balance` dan `deleted_at` bukan perubahan kolom kunci. Semua semantik lain IB-22 tidak berubah. Berlaku juga untuk soft delete rekening (DEC-032) dan reversal |
| IB-23 | Canonical business calculations berada di modul baca bersama `apps/api/src/modules/financial-calculations/`, dipakai Dashboard (Core) dan Reports (Optional). Dashboard tidak bergantung pada modul Reports |
| IB-24 | Fungsi batas periode (DEC-037) berada di `apps/api/src/common/time/` dan dipakai oleh semua query periode |

## 8. Kontrak dan response

| Kode | Keputusan |
|---|---|
| IB-25 | `packages/contracts` berisi tipe TypeScript request dan response, konstanta enum, dan daftar error code. Tanpa library validasi runtime; validasi API tetap memakai class-validator (DEC-018). OpenAPI dibangkitkan dari NestJS dengan `@nestjs/swagger` |
| IB-26 | Format response sukses di `api-overview.md` disetujui: objek tunggal `{ "data": ... }`; daftar `{ "data": [...], "meta": { page, pageSize, totalItems, totalPages } }`. `pageSize` default 25, maksimum 100 |
| IB-27 | Respons transaksi memuat `updatedAt` (temuan audit m2) |
| IB-28 | `GET /accounts/{id}/balance` dipertahankan: tanpa `asOf` mengembalikan `accounts.balance`; dengan `asOf` (instant ISO 8601) mengembalikan saldo historis dari ledger `effective_at ≤ asOf`. Respons menyebut jenisnya (`CURRENT` atau `HISTORICAL`) (temuan audit m3) |

## 9. Konfigurasi

| Kode | Keputusan |
|---|---|
| IB-29 | Environment variable `apps/api`: `NODE_ENV`, `PORT` (default `4000`), `DATABASE_URL`, `WEB_ORIGIN`, `CSRF_SECRET`, `TRUST_PROXY`, serta variabel email sesuai DEC-034 (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`, `EMAIL_FROM`). `SESSION_SECRET` dihapus dari contoh karena token session acak dan disimpan sebagai hash. `apps/web`: `API_INTERNAL_URL` (tujuan `rewrites` di development, dan tujuan `GET /auth/me` dari server untuk proteksi halaman, DEC-052) |
| IB-30 | Konfigurasi divalidasi saat startup; aplikasi gagal start bila variabel wajib tidak ada |

## 10. Dependency yang akan ditambahkan

Sesuai aturan "jangan menambah dependency tanpa kebutuhan nyata", berikut daftar dependency runtime yang dibutuhkan di luar framework dasar. Semuanya akan diverifikasi kompatibilitasnya di awal Phase 1.

| Package | Kebutuhan | Rujukan |
|---|---|---|
| `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg` | ORM dan driver PostgreSQL (Prisma 7 memakai driver adapter) | DEC-007 |
| `class-validator`, `class-transformer` | Validasi DTO | DEC-018 |
| `@nestjs/swagger` | OpenAPI | DEC-018 |
| `argon2` | Hash password Argon2id | DEC-009, IB-11 |
| `@nestjs/authentication` | Session, guard, token verifikasi dan reset | DEC-055 |
| `@nestjs/throttler` | Rate limiting | DEC-009, IB-13 |
| `cookie-parser` | Membaca cookie session dan CSRF | IB-03, IB-07 |
| `nodemailer` | Pengiriman email lewat SMTP | DEC-034 |
| `tailwindcss`, `@tailwindcss/postcss` | Styling `apps/web` | DEC-051 |
| `react-hook-form` | Form finansial `apps/web` | DEC-054 tahap 3.8 |
| Dependency komponen shadcn/ui (`class-variance-authority`, `cn`, `radix-ui`, `lucide-react`; dev: `shadcn`, `tw-animate-css`) | Komponen UI `apps/web`, ditambahkan per komponen yang dipakai | DEC-051 |

Dependency development (pnpm, TypeScript, ESLint, Prettier, Vitest, Testing Library, `@playwright/test` untuk E2E) mengikuti DEC-036. Plugin SWC tidak dipakai (amandemen DEC-036, 25 Desember 2026).
