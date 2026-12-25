# FINORA — Folder Structure

## Tujuan dan ruang lingkup

Dokumen ini menjabarkan struktur repository FINORA berdasarkan **Modular Monorepo — Two Applications** (DEC-007).

**Status:** struktur tingkat atas (`apps/web`, `apps/api`, `packages/contracts`, `packages/shared`) APPROVED. Struktur di dalam tiap aplikasi APPROVED lewat Implementation Blueprint (DEC-047).

## Prinsip

- Satu repository dengan dua aplikasi dan dua shared package.
- Satu folder modul per domain di `apps/api`, mengikuti `module-architecture.md`.
- Modul domain tidak ditempatkan di dalam modul Dashboard.
- `categories` berada di dalam domain `transactions` untuk MVP.
- Business logic dan canonical business calculations hanya di `apps/api`.
- `packages/contracts` hanya berisi kontrak API (tipe request/response, konstanta enum, error code); bukan business logic. Paket ini di-build ke `dist` (otomatis saat `pnpm install` dan `pnpm build`); setelah mengubahnya, jalankan `pnpm --filter @finora/contracts build`.
- `packages/shared` hanya berisi utilitas yang benar-benar dipakai bersama oleh lebih dari satu aplikasi.

## Struktur tingkat atas

```text
finora/
├── apps/
│   ├── web/                  # Next.js frontend (UI, tanpa akses database)
│   └── api/                  # NestJS REST API (business logic, Prisma, PostgreSQL)
├── packages/
│   ├── contracts/            # shared API contracts
│   └── shared/               # utilitas yang benar-benar dipakai bersama
├── docs/
├── CLAUDE.md
├── .env.example
├── .github/workflows/        # CI GitHub Actions (DEC-036)
├── docker-compose.yml        # PostgreSQL 18 lokal dan test (DEC-036)
├── package.json              # field packageManager (pnpm)
├── pnpm-workspace.yaml
├── tsconfig.base.json        # TypeScript strict bersama
└── README.md
```

File workspace mengikuti DEC-036: pnpm workspaces tanpa task runner, ESLint dan Prettier, Vitest.

## `apps/api` (APPROVED, DEC-047)

```text
apps/api/
├── prisma/
│   ├── schema.prisma
│   └── migrations/            # termasuk blok SQL manual (DEC-046)
├── prisma.config.ts
├── src/
│   ├── modules/
│   │   ├── authentication/
│   │   ├── accounts/          # termasuk ledger, posting service, rekonsiliasi
│   │   ├── transactions/      # termasuk reversal, transfers, dan sub-domain categories
│   │   ├── financial-calculations/  # canonical calculations, dipakai Dashboard dan Reports
│   │   ├── dashboard/
│   │   ├── reports/
│   │   └── settings/
│   ├── common/                # config (env, IB-29/30), email (SMTP, DEC-034), errors (RFC 9457), http (setup aplikasi), guards, CSRF, interceptors, idempotency, time (batas periode)
│   ├── database/              # pembuatan PrismaClient, daftar dan seed system categories, entry point seed dan pembersihan session/token (IB-06)
│   ├── generated/prisma/      # Prisma Client hasil `prisma generate` (tidak di-commit)
│   └── main.ts
└── test/
    ├── integration/           # integration test dengan PostgreSQL finora_test
    └── tooling/               # verifikasi tooling (decorator NestJS di Vitest)
```

- Transfers berada di `transactions/`; ledger dan posting service berada di `accounts/`. Tidak ada modul `ledger/` atau `transfers/` terpisah untuk MVP (DEC-023).
- Canonical business calculations berada di modul `financial-calculations/`, dipakai Dashboard dan Reports; Dashboard tidak bergantung pada modul Reports (DEC-047).
- Modul Post-MVP (`budgets`, `goals`, `ai-assistant`) tidak dibuat sebelum dijadwalkan.
- `database/` berisi infrastruktur persistence bersama, bukan business logic. Seed berada di `src` agar ikut di-build dan dapat dijalankan di produksi (DEC-046 P-10). Prisma Client dibangkitkan otomatis saat `pnpm install` (`postinstall`).

Pola isi modul (DEC-047): controller (HTTP concerns saja), service (business rules), repository (persistence), dto (request dan response terpisah).

## `apps/web` (APPROVED, DEC-047)

```text
apps/web/
├── e2e/                       # test E2E Playwright (DEC-036); dijalankan dengan `test:e2e`
└── src/
    ├── app/                   # routing Next.js dan app shell
    ├── features/              # UI per domain: auth, dashboard, transactions, accounts, ...
    ├── components/            # komponen UI bersama; ui/ berisi komponen shadcn/ui (DEC-051)
    ├── lib/                   # API client berbasis packages/contracts (api.ts, endpoint per domain seperti auth-api.ts); server/ hanya untuk kode server (session dari API)
    └── styles/                # design tokens (Tailwind v4 `@theme`, DEC-051)
```

## Catatan

Struktur internal mengikuti DEC-047; tooling mengikuti DEC-036. Perubahan struktur yang signifikan dicatat di ADR.
