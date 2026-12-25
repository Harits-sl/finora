# FINORA — Development Setup

## Tujuan dan ruang lingkup

Checklist penyiapan lingkungan pengembangan lokal FINORA.

## Status

Kerangka monorepo, Docker Compose, dan tooling test sudah tersedia (Phase 1, 25 Desember 2026). Prisma schema, migration, seed, dan CI menyusul di Phase 1; langkah terkait ditandai "menyusul".

## Prasyarat

| Prasyarat | Status |
|---|---|
| Node.js 24 | APPROVED |
| PostgreSQL 18 (minimum 18, patch release terbaru) di development, testing, staging, dan production | APPROVED (DEC-031) |
| pnpm (versi mengikuti field `packageManager`) | APPROVED (DEC-036) |
| Docker (Docker Compose) untuk PostgreSQL 18 lokal dan integration test | APPROVED (DEC-036) |
| Penyedia email untuk development | OPEN (DEC-034) |

## Langkah setup

1. Clone repository.
2. Install Node.js 24 dan pnpm (versi sesuai field `packageManager`, misalnya lewat `corepack enable`), lalu jalankan `pnpm install` di root.
3. Salin `.env.example` menjadi `.env` lokal; jangan commit secret.
4. Jalankan PostgreSQL 18: `docker compose up -d --wait`. Database `finora_dev` dibuat otomatis, dan `finora_test` dibuat oleh `docker/postgres/init/` saat volume pertama kali dibuat (DEC-036). Versi di bawah 18 tidak didukung karena `uuidv7()` baru tersedia di PostgreSQL 18 (DEC-031).
5. *(Menyusul)* Jalankan Prisma migration (`migrate dev`; tidak pernah `db push`, DEC-046) dan seed (termasuk system categories dan "Lainnya" untuk income dan expense, DEC-040). Seed melakukan upsert berdasarkan `system_key`, aman dijalankan ulang, dan juga dijalankan di produksi (DEC-046).
6. Jalankan dua proses terpisah: `pnpm --filter @finora/api start:dev` (port 4000) dan `pnpm --filter @finora/web dev` (port 3000; `/api/v1/*` diteruskan ke API, DEC-047 IB-01).
7. Pemeriksaan kualitas dari root:

   | Perintah | Fungsi |
   |---|---|
   | `pnpm lint` | ESLint seluruh workspace |
   | `pnpm format:check` / `pnpm format` | Cek atau rapikan format Prettier |
   | `pnpm typecheck` | `tsc --noEmit` di setiap package |
   | `pnpm test` | Vitest di setiap package (integration test memakai `finora_test`) |
   | `pnpm build` | `nest build` dan `next build` |

Catatan: cache Vitest (`node_modules/.vitest-cache`) tidak kedaluwarsa ketika isi `tsconfig` berubah; hapus folder tersebut setelah mengubah opsi compiler.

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
