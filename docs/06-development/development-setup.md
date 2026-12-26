# FINORA — Development Setup

## Tujuan dan ruang lingkup

Checklist penyiapan lingkungan pengembangan lokal FINORA.

## Status

Kerangka monorepo, Docker Compose, tooling test, Prisma schema, migration awal, dan seed sudah tersedia (Phase 1, 25 Desember 2026). CI GitHub Actions: `.github/workflows/ci.yml` (tahap 3.0, DEC-054).

## Prasyarat

| Prasyarat | Status |
|---|---|
| Node.js 24 | APPROVED |
| PostgreSQL 18 (minimum 18, patch release terbaru) di development, testing, staging, dan production | APPROVED (DEC-031) |
| pnpm (versi mengikuti field `packageManager`) | APPROVED (DEC-036) |
| Docker (Docker Compose) untuk PostgreSQL 18 lokal dan integration test | APPROVED (DEC-036) |
| Mailpit (server SMTP lokal) untuk email development dan test; bagian dari Docker Compose | APPROVED (DEC-034) |

## Langkah setup

1. Clone repository.
2. Install Node.js 24 dan pnpm (versi sesuai field `packageManager`, misalnya lewat `corepack enable`), lalu jalankan `pnpm install` di root. Install juga membangkitkan Prisma Client (`postinstall`).
3. Salin `.env.example` menjadi `.env` lokal; jangan commit secret. Isi `CSRF_SECRET` dengan nilai acak minimal 32 karakter, misalnya hasil `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. `NODE_ENV` wajib diisi; API menolak start dan menyebut seluruh variabel yang salah bila konfigurasi tidak valid (IB-30).
4. Jalankan PostgreSQL 18 dan Mailpit: `docker compose up -d --wait`. Email yang dikirim aplikasi di development tertangkap Mailpit dan dapat dilihat di `http://localhost:8025` (DEC-034). Port kedua service hanya terbuka di `127.0.0.1`. Database `finora_dev` dibuat otomatis, dan `finora_test` dibuat oleh `docker/postgres/init/` saat volume pertama kali dibuat (DEC-036). Versi di bawah 18 tidak didukung karena `uuidv7()` baru tersedia di PostgreSQL 18 (DEC-031).
5. Terapkan migration ke `finora_dev`: `pnpm --filter @finora/api db:migrate` (`prisma migrate dev`; tidak pernah `db push`, DEC-046). Lalu jalankan seed: `pnpm --filter @finora/api db:seed` (build lalu menjalankan `dist/database/seed.js`). Seed melakukan upsert system categories berdasarkan `system_key`, termasuk "Lainnya" untuk income dan expense (DEC-040), aman dijalankan ulang, dan juga dijalankan di produksi (DEC-046). Di produksi: `db:deploy` (`prisma migrate deploy`) lalu `node dist/database/seed.js`.
6. Jalankan dua proses terpisah: `pnpm --filter @finora/api start:dev` (port 4000; memuat `.env` di root) dan `pnpm --filter @finora/web dev` (port 3000; `/api/v1/*` diteruskan ke API, DEC-047 IB-01). Dokumen OpenAPI tersedia di `http://localhost:4000/api/v1/docs` (DEC-048). Request yang mengubah state wajib membawa `Origin` = `WEB_ORIGIN` (IB-08), sehingga "Try it out" Swagger untuk `POST`/`PUT`/`PATCH`/`DELETE` dari port 4000 ditolak `403 CSRF_INVALID`; uji lewat frontend di port 3000 atau `curl` dengan header `Origin: http://localhost:3000` (dan `X-CSRF-Token` untuk endpoint yang wajib session). Di produksi, `node dist/main.js` membaca environment proses dan tidak memuat file `.env`.
7. Pemeriksaan kualitas dari root:

   | Perintah | Fungsi |
   |---|---|
   | `pnpm lint` | ESLint seluruh workspace |
   | `pnpm format:check` / `pnpm format` | Cek atau rapikan format Prettier |
   | `pnpm typecheck` | `tsc --noEmit` di setiap package |
   | `pnpm test` | Vitest di setiap package (integration test memakai `finora_test`) |
   | `pnpm build` | `nest build` dan `next build` |

Catatan test:
- `pnpm test` di `apps/api` menjalankan dua project Vitest: `unit` dan `integration`. Project `integration` membutuhkan PostgreSQL dari Docker Compose. Global setup-nya menghapus dan membangun ulang schema `finora_test` dari file migration (`migrate deploy`), lalu menjalankan seed. Setup menolak berjalan bila nama database tidak berakhiran `_test`.
- Hanya project unit: `pnpm --filter @finora/api exec vitest run --project unit`.
- Database test diambil dari `TEST_DATABASE_URL`; bila kosong, default-nya `postgresql://finora:finora@localhost:5432/finora_test` sesuai Docker Compose. Integration test email memakai Mailpit (`TEST_SMTP_HOST`, `TEST_SMTP_PORT`, `TEST_MAILPIT_URL`; default `localhost:1025` dan `http://localhost:8025`).
- Cache Vitest (`node_modules/.vitest-cache`) tidak kedaluwarsa ketika isi `tsconfig` berubah; hapus folder tersebut setelah mengubah opsi compiler.

E2E (Playwright, DEC-036; tahap 2.12):
- Pasang browser sekali per mesin: `pnpm --filter @finora/web exec playwright install chromium` (sekitar 1 GB di folder cache Playwright pengguna).
- Jalankan: `pnpm --filter @finora/web test:e2e`. Playwright sendiri membangun lalu menjalankan API di port 4100 (database `finora_test` setelah `migrate deploy` dan seed) dan web hasil `next build` di port 3100, sehingga tidak bentrok dengan server development di 3000/4000, dan hitungan rate limit in-memory selalu mulai dari nol. Docker Compose (PostgreSQL dan Mailpit) harus berjalan.
- Jangan jalankan bersamaan dengan integration test API: keduanya memakai `finora_test`, dan global setup integration test menghapus schema-nya. Jangan pula bersamaan dengan `next dev` di `apps/web`, karena `next build` menulis folder `.next` yang sama.
- E2E tidak termasuk `pnpm test` karena membutuhkan Docker, build, dan browser. Spec berada di `apps/web/e2e/`; hasil kegagalan (trace) di `apps/web/test-results/` (diabaikan git).

Komponen UI (DEC-051): tambahkan komponen shadcn/ui dengan `pnpm --filter @finora/web exec shadcn add <nama>`, lalu periksa hasilnya: ganti warna bawaan dengan token DEC-020 (misalnya `text-primary` untuk teks menjadi `text-link`, hover berbasis opacity menjadi token hover). Token didefinisikan di `apps/web/src/styles/globals.css`; test `tokens.test.ts` memastikan nilainya sama dengan `docs/02-design/color-palette.md` dan lolos WCAG AA di kedua tema. `next build` mengunduh font Inter (`next/font/google`), sehingga build membutuhkan akses internet.

Pembersihan session dan token (IB-06): `pnpm --filter @finora/api auth:cleanup` menjalankan `dist/database/cleanup-auth.js` (jalankan `pnpm --filter @finora/api build` lebih dulu). Script menghapus session yang dicabut atau melewati idle timeout, serta token yang kedaluwarsa (token yang sudah dipakai langsung dihapus saat dipakai, DEC-055). Script aman dijalankan berulang kali dan bersamaan dengan API. Di produksi, cron VPS harian menjalankan `node dist/database/cleanup-auth.js` dengan `DATABASE_URL` dari environment proses, misalnya `0 3 * * *`.

Membuat migration baru: ubah `schema.prisma`, jalankan `pnpm --filter @finora/api exec prisma migrate dev --create-only --name <nama>`, periksa SQL-nya (tambahkan SQL manual bila perlu), lalu `db:migrate`. Jangan hapus blok SQL manual di migration lama.

## Environment variable (DEC-047)

```dotenv
# apps/api
NODE_ENV=development
PORT=4000
DATABASE_URL=
WEB_ORIGIN=http://localhost:3000
CSRF_SECRET=
TRUST_PROXY=
# email lewat SMTP (DEC-034); nilai untuk Mailpit lokal
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=FINORA <no-reply@finora.local>

# apps/web
API_INTERNAL_URL=http://localhost:4000

# integration test (opsional; default mengikuti Docker Compose)
TEST_DATABASE_URL=
```

Konfigurasi divalidasi saat startup; aplikasi gagal start bila variabel wajib tidak ada. Jangan isi nilai rahasia pada file contoh.
