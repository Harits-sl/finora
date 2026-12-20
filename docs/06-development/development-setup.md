# FINORA — Development Setup

## Tujuan dan ruang lingkup

Checklist penyiapan lingkungan pengembangan lokal FINORA.

## Status

Stack sudah APPROVED (DEC-007), tetapi repository belum dibuat dan tooling belum diputuskan (DEC-036). Perintah konkret ditambahkan saat persiapan repository (Project Final Rules §18 langkah 5).

## Prasyarat

| Prasyarat | Status |
|---|---|
| Node.js 24 | APPROVED |
| PostgreSQL | APPROVED; versi OPEN (DEC-031) |
| Package manager dan workspace tool | OPEN (DEC-036) |
| Cara menjalankan PostgreSQL lokal dan untuk integration test | OPEN (DEC-036) |
| Penyedia email untuk development | OPEN (DEC-034) |

## Langkah setup (template)

1. Clone repository.
2. Install Node.js 24 dan dependency workspace.
3. Salin `.env.example` menjadi `.env` lokal; jangan commit secret.
4. Jalankan PostgreSQL lokal.
5. Jalankan Prisma migration dan seed (termasuk system categories).
6. Jalankan `apps/api` dan `apps/web` sebagai dua proses terpisah.
7. Jalankan lint, type check, build, dan test.

## Environment variable (contoh nama, PROPOSED)

```dotenv
# apps/api
NODE_ENV=development
DATABASE_URL=
SESSION_SECRET=
WEB_ORIGIN=http://localhost:3000

# apps/web
API_BASE_URL=http://localhost:4000/api/v1
```

Nama dan kebutuhan variabel final ditetapkan di Implementation Blueprint. Jangan isi nilai rahasia pada file contoh.
