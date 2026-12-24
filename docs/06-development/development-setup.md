# FINORA — Development Setup

## Tujuan dan ruang lingkup

Checklist penyiapan lingkungan pengembangan lokal FINORA.

## Status

Stack (DEC-007) dan tooling (DEC-036) sudah APPROVED, tetapi repository belum dibuat. Perintah konkret ditambahkan saat persiapan repository (Project Final Rules §18 langkah 5).

## Prasyarat

| Prasyarat | Status |
|---|---|
| Node.js 24 | APPROVED |
| PostgreSQL 18 (minimum 18, patch release terbaru) di development, testing, staging, dan production | APPROVED (DEC-031) |
| pnpm (versi mengikuti field `packageManager`) | APPROVED (DEC-036) |
| Docker (Docker Compose) untuk PostgreSQL 18 lokal dan integration test | APPROVED (DEC-036) |
| Penyedia email untuk development | OPEN (DEC-034) |

## Langkah setup (template)

1. Clone repository.
2. Install Node.js 24 dan pnpm, lalu dependency workspace dengan `pnpm install`.
3. Salin `.env.example` menjadi `.env` lokal; jangan commit secret.
4. Jalankan PostgreSQL 18 lewat Docker Compose (database `finora_dev` dan `finora_test`, DEC-036). Versi di bawah 18 tidak didukung karena `uuidv7()` baru tersedia di PostgreSQL 18 (DEC-031).
5. Jalankan Prisma migration (`migrate dev`; tidak pernah `db push`, DEC-046) dan seed (termasuk system categories dan "Lainnya" untuk income dan expense, DEC-040). Seed melakukan upsert berdasarkan `system_key`, aman dijalankan ulang, dan juga dijalankan di produksi (DEC-046).
6. Jalankan `apps/api` dan `apps/web` sebagai dua proses terpisah.
7. Jalankan lint (ESLint, Prettier), type check, build, dan test (Vitest; integration test memakai `finora_test`).

## Environment variable (DEC-047)

```dotenv
# apps/api
NODE_ENV=development
PORT=4000
DATABASE_URL=
WEB_ORIGIN=http://localhost:3000
CSRF_SECRET=
TRUST_PROXY=
# variabel email mengikuti DEC-034

# apps/web
API_INTERNAL_URL=http://localhost:4000
```

Konfigurasi divalidasi saat startup; aplikasi gagal start bila variabel wajib tidak ada. Jangan isi nilai rahasia pada file contoh.
