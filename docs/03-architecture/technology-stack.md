# FINORA — Technology Stack

## Tujuan dan ruang lingkup

Dokumen ini mencatat technology stack FINORA yang sudah disetujui beserta aturan pemakaiannya.

## Status keputusan

**APPROVED (DEC-007, 20 Desember 2026).** Arsitektur: **Modular Monorepo — Two Applications**.

| Lapisan | Pilihan | Status |
|---|---|---|
| Runtime | Node.js 24 | APPROVED |
| Language | TypeScript | APPROVED |
| Frontend | Next.js (`apps/web`) | APPROVED |
| Backend | NestJS REST API (`apps/api`) | APPROVED |
| Shared API contracts | `packages/contracts` | APPROVED |
| Shared utilities | `packages/shared` | APPROVED |
| Database | PostgreSQL 18 (minimum 18, patch release terbaru), satu database; UUID v7 dibuat oleh `uuidv7()` native | APPROVED (DEC-031) |
| ORM | Prisma ORM 7 | APPROVED |
| Validation (API) | class-validator dan class-transformer pada DTO NestJS | APPROVED (DEC-018) |
| API contract | OpenAPI/Swagger | APPROVED (DEC-018) |
| Authentication | Session cookie, Argon2id, CSRF protection, rate limiting | APPROVED (DEC-009) |
| Cache/queue | Tidak ada; Redis bukan dependency wajib MVP | APPROVED |
| Deployment | VPS | APPROVED |
| Package manager dan workspace | pnpm workspaces, tanpa task runner | APPROVED (DEC-036) |
| Lint dan format | ESLint (typescript-eslint), Prettier | APPROVED (DEC-036) |
| Test | Vitest (unit, integration, komponen dengan Testing Library); Playwright untuk E2E (alur Authentication, tahap 2.12) | APPROVED (DEC-036) |
| PostgreSQL lokal dan test | Docker Compose `postgres:18` | APPROVED (DEC-036) |
| CI | GitHub Actions dengan service container `postgres:18` | APPROVED (DEC-036) |
| Email delivery | SMTP lewat `nodemailer`; Mailpit di development dan test; penyedia produksi dipilih saat deployment | APPROVED (DEC-034) |
| Styling dan komponen frontend | Tailwind CSS v4; komponen shadcn/ui (Radix) disalin ke repository | APPROVED (DEC-051) |

## Versi terpasang (Phase 1)

Versi major yang dipakai saat repository disiapkan (25 Desember 2026). Versi persis dikunci di `pnpm-lock.yaml`.

| Paket | Versi | Catatan |
|---|---|---|
| pnpm | 11.1.2 | Dikunci lewat `packageManager` |
| TypeScript | 6.0 | TypeScript 7 belum didukung `typescript-eslint` |
| NestJS | 12 | Paket ESM; `apps/api` memakai `"type": "module"` |
| Next.js | 16 | React 19 |
| ESLint | 10 | Dengan `typescript-eslint`, `@next/eslint-plugin-next`, dan `eslint-plugin-react-hooks`. `eslint-config-next` tidak dipakai karena membawa plugin yang belum mendukung ESLint 10; akibatnya aturan `jsx-a11y` belum aktif |
| Vitest | 5 | Transformer bawaan (Oxc); tanpa SWC (DEC-036) |

## Aturan arsitektur

- Satu repository, satu PostgreSQL database.
- Dua aplikasi dengan proses runtime terpisah: `apps/web` dan `apps/api`.
- Business logic hanya berada di NestJS.
- Frontend tidak boleh mengakses Prisma atau PostgreSQL secara langsung; seluruh data melalui REST API.
- Tidak menggunakan microservices untuk MVP.
- Jangan menambahkan infrastruktur atau dependency tanpa kebutuhan nyata. Setiap dependency baru disertai alasan.

## Jangan lakukan

- Menambahkan teknologi hanya karena tren.
- Menyimpan secret di repository.
- Menempatkan aturan bisnis atau perhitungan keuangan di `apps/web` atau `packages/shared`.
