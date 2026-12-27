# FINORA Documentation

Dokumentasi resmi perencanaan dan pengembangan FINORA, aplikasi **Personal Finance Management** berbasis web.

## Status

Dokumentasi ini diselaraskan dengan **FINORA — Project Final Rules** (`../CLAUDE.md`) pada 20 Desember 2026. Keputusan yang sudah disetujui berstatus APPROVED di ADR; hal yang belum diputuskan berstatus OPEN dan dirujuk dengan nomor DEC di [`07-decisions/architecture-decision-records.md`](07-decisions/architecture-decision-records.md).

Phase 1, Phase 2 (Authentication), dan backend Phase 3 (Accounts, Categories, Transactions, Transfers, reversal) sudah diimplementasikan. UI finansial, Dashboard, dan deployment belum; lihat `06-development/development-roadmap.md`.

## Struktur

| Folder | Isi |
|---|---|
| [`01-product/`](01-product/) | [Project overview](01-product/project-overview.md), [PRD](01-product/product-requirements.md), [MVP scope](01-product/mvp-scope.md), [personas](01-product/user-personas.md) |
| [`02-design/`](02-design/) | [Color palette](02-design/color-palette.md), [design system](02-design/design-system.md), [UI/UX guidelines](02-design/ui-ux-guidelines.md), [wireframes](02-design/wireframes.md) |
| [`03-architecture/`](03-architecture/) | [System architecture](03-architecture/system-architecture.md), [module architecture](03-architecture/module-architecture.md), [folder structure](03-architecture/folder-structure.md), [technology stack](03-architecture/technology-stack.md) |
| [`04-database/`](04-database/) | [Database design](04-database/database-design.md), [ERD](04-database/erd.md), [data dictionary](04-database/data-dictionary.md), [schema & constraint catalog](04-database/schema-constraint-catalog.md) (draft) |
| [`05-api/`](05-api/) | [API overview](05-api/api-overview.md), [API endpoints](05-api/api-endpoints.md) |
| [`06-development/`](06-development/) | [Development setup](06-development/development-setup.md), [coding guidelines](06-development/coding-guidelines.md), [roadmap](06-development/development-roadmap.md), [implementation blueprint](06-development/implementation-blueprint.md) |
| [`07-decisions/`](07-decisions/) | [Decision log / ADR](07-decisions/architecture-decision-records.md) |

## Single source of truth

Urutan prioritas sumber kebenaran mengikuti Project Final Rules §2: keputusan eksplisit terbaru yang disetujui pengguna → ADR → product requirements dan business rules → domain model dan dokumentasi database → API contract → UI/UX dan design system → dokumentasi implementasi → source code.

Agar tidak ada definisi ganda, setiap topik punya satu dokumen pemilik. Dokumen lain merujuk, tidak menulis ulang.

| Topik | Dokumen pemilik |
|---|---|
| Status keputusan (APPROVED / OPEN) | `07-decisions/architecture-decision-records.md` |
| Daftar modul dan canonical business calculations | `03-architecture/module-architecture.md` |
| Business rules integritas data finansial | `04-database/database-design.md` |
| Nama dan tipe field data | `04-database/data-dictionary.md` |
| Konvensi API dan format error | `05-api/api-overview.md` |
| Nilai warna | `02-design/color-palette.md` |
| Pembagian cakupan MVP | `01-product/mvp-scope.md` |

## Cara menggunakan

1. Mulai dari [`01-product/project-overview.md`](01-product/project-overview.md).
2. Periksa status keputusan di ADR sebelum menganggap sesuatu sudah final.
3. Jangan memperlakukan contoh skema, endpoint, atau struktur folder sebagai implementasi final.
4. Saat keputusan OPEN disetujui, perbarui ADR terlebih dahulu, lalu dokumen turunannya.
5. Sinkronkan dokumentasi dengan kode saat implementasi dimulai.

## Status keputusan utama

| Area | Status | Rujukan |
|---|---|---|
| Produk | Personal Finance Management untuk individu, pasar Indonesia, IDR | DEC-021 |
| Platform | Web-first; native mobile Post-MVP | DEC-003 |
| Arsitektur | Modular Monorepo — Two Applications (Next.js + NestJS) | DEC-001, DEC-007 |
| Tipe rekening | `CASH`, `BANK`, `E_WALLET`, `OTHER`; kartu kredit tidak didukung di MVP | DEC-038 |
| Ledger entry | `entry_type` (jenis pergerakan) dan `source_type` (entitas sumber) dengan kombinasi yang dijaga CHECK constraint; satu tabel `reversals` | DEC-043 |
| Waktu transaksi | Tanggal masa depan ditolak, backdated diizinkan; `occurredAt` opsional dengan default waktu server; semua timestamp `TIMESTAMPTZ` | DEC-044 |
| Idempotency | `Idempotency-Key` wajib untuk `POST /accounts`, `/transactions`, `/transfers`; tabel umum `idempotency_keys` dengan replay respons pertama | DEC-033 |
| Ownership di database | Composite FK `(…_id, user_id, currency_code)` / `(…_id, user_id)` pada tabel finansial; `ON DELETE RESTRICT` | DEC-045 |
| Schema & constraint | Katalog constraint dan index seluruh tabel MVP (`04-database/schema-constraint-catalog.md`) | DEC-046 |
| Urutan daftar | Transaksi dan transfer `occurredAt DESC, createdAt DESC, id DESC`; ledger `effectiveAt DESC, createdAt DESC, id DESC`; lainnya `createdAt DESC, id DESC` | DEC-029 |
| Zona waktu | `users.timezone` (WIB/WITA/WIT, default `Asia/Jakarta`); periode = tanggal lokal, rentang setengah terbuka; minggu mulai Senin | DEC-037 |
| Penamaan field | JSON dan Prisma `camelCase`, database `snake_case` lewat `@map`; boolean `is…`; relasi di response sebagai objek ringkasan | DEC-028 |
| Status HTTP error | 400 input salah, 404 tidak ada/bukan milik, 409 bentrok, 422 business rule; perilaku klien dari `code` | DEC-027 |
| Tooling | pnpm workspaces, ESLint + Prettier, Vitest, Playwright (E2E), Docker Compose `postgres:18`, GitHub Actions | DEC-036 |
| Implementation Blueprint | Topologi same-origin, session, CSRF, password, rate limiting, idempotency, struktur backend, kontrak, konfigurasi | DEC-047 |
| Dokumen OpenAPI | `/api/v1/docs` dan `/api/v1/docs/openapi.json`, hanya di luar produksi | DEC-048 |
| Nilai enum | UPPER_SNAKE_CASE di PostgreSQL, Prisma, dan JSON API, tanpa mapping | DEC-042 |
| Kategori transaksi | Wajib untuk income/expense dengan tipe cocok; "Lainnya" selalu tersedia; transfer dan opening balance tanpa kategori | DEC-014, DEC-040 |
| Hapus rekening | Soft delete hanya untuk saldo nol; selain itu `ACCOUNT_BALANCE_NOT_ZERO` | DEC-032 |
| Kepemilikan saldo | Accounts memiliki ledger, saldo, dan posting service; Transactions (termasuk transfer dan reversal) memanggilnya | DEC-023 |
| Database | PostgreSQL 18, Prisma ORM 7, UUID v7 dari `uuidv7()` database | DEC-007, DEC-019, DEC-031 |
| Cakupan MVP | Core: Authentication, Accounts, Categories, Transactions, Transfers, Dashboard | DEC-008 |
| Authentication | Email/password, verifikasi email wajib sebelum login, session cookie, CSRF, Argon2id | DEC-009, DEC-035 |
| Saldo | Hybrid Stored Balance + Ledger; saldo tidak boleh negatif | DEC-011 |
| Koreksi transaksi | Reversal, tanpa hapus langsung | DEC-012 |
| API | REST `/api/v1`, OpenAPI, RFC 9457 | DEC-018 |
| Desain | Light/dark, collapsible sidebar, Inter, `#2684FF` / `#1769D2` / `#39D98A` | DEC-004, DEC-005, DEC-020 |
| AI Assistant | Post-MVP | DEC-006 |
| Pengiriman email | SMTP lewat `nodemailer`, Mailpit di development, penyedia produksi dipilih saat deployment; dikirim setelah commit tanpa retry otomatis | DEC-034 |
| Registrasi | Selalu `204`; email terdaftar menerima pemberitahuan, tidak ada `409` (tanpa user enumeration) | DEC-049 |
| Rencana Phase 2 | Backend auth dulu (tahap 2.1–2.7); batas field; token email di fragment URL; satu bentuk objek user | DEC-050 |
| Styling frontend | Tailwind CSS v4; komponen shadcn/ui disalin ke repository | DEC-051 |
| Rencana UI auth | Tahap 2.8–2.12; form auth tanpa library (React Hook Form untuk form finansial, DEC-054); proteksi halaman di server; tema mengikuti sistem | DEC-052 |
| Library authentication | `@nestjs/authentication` untuk session, guard, verifikasi email, dan reset password; login belum terverifikasi dijawab `401` generik | DEC-055 |
| Teks error UI | Ditentukan frontend dari `code` dan nama field; batas field di `packages/contracts` | DEC-053 |
| Keputusan terbuka | DEC-039 | ADR Bagian 2 |

**Tanggal snapshot:** 20 Desember 2026.
