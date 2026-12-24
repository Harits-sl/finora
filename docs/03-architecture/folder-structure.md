# FINORA — Folder Structure

## Tujuan dan ruang lingkup

Dokumen ini menjabarkan struktur repository FINORA berdasarkan **Modular Monorepo — Two Applications** (DEC-007).

**Status:** struktur tingkat atas (`apps/web`, `apps/api`, `packages/contracts`, `packages/shared`) APPROVED. Struktur di dalam tiap aplikasi berstatus PROPOSED dan difinalkan pada Implementation Blueprint.

## Prinsip

- Satu repository dengan dua aplikasi dan dua shared package.
- Satu folder modul per domain di `apps/api`, mengikuti `module-architecture.md`.
- Modul domain tidak ditempatkan di dalam modul Dashboard.
- `categories` berada di dalam domain `transactions` untuk MVP.
- Business logic dan canonical business calculations hanya di `apps/api`.
- `packages/contracts` hanya berisi kontrak API (tipe request/response); bukan business logic.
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

## `apps/api` (PROPOSED)

```text
apps/api/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── modules/
│   │   ├── authentication/
│   │   ├── accounts/          # termasuk ledger, posting service, rekonsiliasi
│   │   ├── transactions/      # termasuk reversal, transfers, dan sub-domain categories
│   │   ├── dashboard/
│   │   ├── reports/
│   │   └── settings/
│   ├── common/                # error filter RFC 9457, guards, interceptors, idempotency (PROPOSED)
│   └── main.ts
└── test/                      # integration test dengan PostgreSQL
```

- Transfers berada di `transactions/`; ledger dan posting service berada di `accounts/`. Tidak ada modul `ledger/` atau `transfers/` terpisah untuk MVP (DEC-023).
- Canonical business calculations ditempatkan di modul backend yang dipakai bersama oleh Dashboard dan Reports; lokasinya ditetapkan di Implementation Blueprint.
- Modul Post-MVP (`budgets`, `goals`, `ai-assistant`) tidak dibuat sebelum dijadwalkan.

Pola isi modul (PROPOSED): controller (HTTP concerns saja), service (business rules), repository (persistence), dto (request dan response terpisah).

## `apps/web` (PROPOSED)

```text
apps/web/
└── src/
    ├── app/                   # routing Next.js dan app shell
    ├── features/              # UI per domain: dashboard, transactions, accounts, ...
    ├── components/            # komponen UI bersama
    ├── lib/                   # API client berbasis packages/contracts
    └── styles/                # design tokens
```

## Catatan

Struktur internal difinalkan bersama Implementation Blueprint (tooling: DEC-036).
