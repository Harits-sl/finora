# FINORA — Development Roadmap

## Tujuan dan ruang lingkup

Dokumen ini menyusun **urutan kerja** yang disarankan, bukan komitmen tanggal. Isi tiap fase mengikuti `../01-product/mvp-scope.md` (DEC-008); bila cakupan berubah, kedua dokumen diperbarui bersamaan. Urutan prioritas mengikuti Project Final Rules §18.

## Phase 0 — Dokumentasi dan desain teknis

| Pekerjaan | Status |
|---|---|
| Final Consistency Review seluruh dokumentasi | Selesai 20 Desember 2026 |
| Penyelarasan ADR dan dokumen turunan dengan Project Final Rules | Selesai 20 Desember 2026 |
| Keputusan yang memengaruhi migration pertama: DEC-023, DEC-026, DEC-030, DEC-031, DEC-032, DEC-038, DEC-040, DEC-041, DEC-033, DEC-042, DEC-043, DEC-044, DEC-045, DEC-046 | APPROVED 20–23 Desember 2026 |
| Final Pre-Migration Audit (schema, constraint, index, ownership, soft delete, ledger, UUID v7, presisi uang, konsistensi API ↔ database) | Selesai: 7 blocker (DEC-033, DEC-038, DEC-042–DEC-045) dan temuan sedang M1–M10 (Schema & Constraint Catalog, DEC-046) |
| Spike Prisma 7 + PostgreSQL 18: constraint di luar Prisma schema dapat dibuat dan tidak dihapus migration berikutnya (DEC-046) | Selesai 24 Desember 2026; seluruh konstruksi berhasil (amandemen DEC-046) |
| Keputusan yang memengaruhi API contract: DEC-027, DEC-028, DEC-029, DEC-035 | APPROVED 24 Desember 2026 |
| Finalisasi Implementation Blueprint | APPROVED 24 Desember 2026 (DEC-047) |
| Finalisasi database schema (Prisma) dan API contract | Schema selesai 25 Desember 2026 (Phase 1); OpenAPI dibangkitkan bersama endpoint |
| Keputusan tooling: DEC-036 | APPROVED 24 Desember 2026 |
| Pengiriman email: DEC-034 (dibutuhkan sebelum Phase 2 Authentication) | APPROVED 25 Desember 2026 |

Coding fitur tidak dimulai sebelum keputusan dan dokumen yang menjadi dependensinya cukup matang.

## Phase 1 — Repository dan fondasi teknis

| Pekerjaan | Status |
|---|---|
| Monorepo, kerangka `apps/api` dan `apps/web`, Docker Compose, verifikasi tooling test | Selesai 25 Desember 2026 |
| Prisma schema, migration awal (termasuk SQL manual), seed system categories, test constraint | Selesai 25 Desember 2026 |
| Error handling RFC 9457, validasi DTO, OpenAPI, konfigurasi startup | Selesai 25 Desember 2026 (DEC-048 untuk penyajian OpenAPI) |
| Mekanisme idempotency umum | Selesai 25 Desember 2026; dipakai endpoint pembuatan rekening, transaksi, dan transfer di Phase 3 |
| CI GitHub Actions | Selesai 26 Desember 2026 sebagai tahap 3.0 (DEC-054) |

- Setup monorepo: `apps/web`, `apps/api`, `packages/contracts`, `packages/shared`.
- Setup PostgreSQL 18, Prisma 7, dan migration awal dengan primary key `DEFAULT uuidv7()` (DEC-031).
- Error handling RFC 9457, validasi DTO, OpenAPI.
- Mekanisme idempotency umum (`idempotency_keys`, DEC-033), dipakai oleh pembuatan rekening, transaksi, dan transfer pada Phase 3.
- CI dengan lint, type check, build, dan test (termasuk integration test PostgreSQL 18). CI wajib memverifikasi bahwa UUID yang dihasilkan adalah v7, misalnya `uuid_extract_version(id) = 7` (DEC-031).

## Phase 2 — Authentication (Core MVP)

Backend lebih dulu dengan tahap 2.1–2.7 (DEC-050); UI auth menyusul: library styling sudah diputuskan (Tailwind CSS v4 + shadcn/ui, DEC-051); token DEC-020 disetujui 25 Desember 2026 sebelum komponen pertama dipasang. Seluruh tahap Phase 2 selesai 26 Desember 2026.

| Tahap | Status |
|---|---|
| 2.1 Email (Mailpit, SMTP, template) | Selesai 25 Desember 2026 |
| 2.2 Registrasi dan verifikasi email | Selesai 25 Desember 2026 |
| 2.3 Session | Selesai 25 Desember 2026 |
| 2.4 CSRF | Selesai 25 Desember 2026 |
| 2.5 Forgot, reset, dan change password | Selesai 25 Desember 2026 |
| 2.6 Rate limiting | Selesai 25 Desember 2026 |
| 2.7 CLI pembersihan, kontrak, OpenAPI, dokumen | Selesai 25 Desember 2026 |
| 2.8 Fondasi UI (DEC-052) | Selesai 25 Desember 2026 |
| 2.9 API client | Selesai 25 Desember 2026 |
| 2.10 Halaman auth | Selesai 26 Desember 2026 |
| 2.11 Area login dan keamanan akun | Selesai 26 Desember 2026 |
| 2.12 E2E Playwright | Selesai 26 Desember 2026 |

- Registrasi, verifikasi email, login, logout, password reset, change password.
- Session cookie dengan idle/absolute timeout, daftar dan pencabutan session.
- CSRF protection dan rate limiting.
- Uji ownership isolation sebagai pola dasar seluruh modul.

## Phase 3 — Core finance (Core MVP)

Rincian tahap mengikuti DEC-054 (APPROVED 26 Desember 2026): CI lebih dulu, backend 3.1–3.7, lalu UI 3.8–3.10.

| Tahap | Cakupan | Status |
|---|---|---|
| 3.0 | CI GitHub Actions | Selesai 26 Desember 2026 (`.github/workflows/ci.yml`; job verify dan e2e hijau) |
| 3.1 | Accounts posting service dan rekonsiliasi | Selesai 26 Desember 2026 (amandemen IB-22 disetujui) |
| 3.2 | Accounts API (opening balance, soft delete) | Selesai 26 Desember 2026 |
| 3.3 | Categories API | Selesai 26 Desember 2026 |
| 3.4 | Transactions API | Selesai 26 Desember 2026 |
| 3.5 | Transfer API | Selesai 27 Desember 2026 |
| 3.6 | Reversal transaksi dan transfer | Selesai 27 Desember 2026 |
| 3.7 | Integration test integritas, dokumen, OpenAPI | Selesai 27 Desember 2026 |
| 3.8 | UI: sidebar, Accounts, Categories | Selesai 27 Desember 2026 |
| 3.9 | UI: Transactions dan Transfers | Selesai 27 Desember 2026 |
| 3.10 | E2E alur finansial | Selesai 27 Desember 2026 |

Urutan fondasi backend (DEC-023). Transactions dan Transfer tidak boleh membangun mekanisme saldo sendiri, sehingga posting service dibangun lebih dulu:

1. Database schema dan migration (Phase 1).
2. Accounts module dan posting service (ledger, update saldo atomik, validasi saldo, locking, penolakan posting ke rekening soft-deleted), termasuk soft delete rekening bersaldo nol (DEC-032).
3. Opening balance.
4. Transactions module, termasuk categories hybrid (system + user, hide, soft delete) dan kategori wajib dengan seed "Lainnya" untuk income dan expense (DEC-040).
5. Transfer dengan idempotency.
6. Reversal transaksi dan transfer reversal.
7. Reconciliation dan pengujian integritas saldo: atomicity, idempotency, concurrency, constraint reversal, dan tidak ada jalur penulisan saldo selain posting service.

## Phase 4 — Dashboard dan insight awal

| Pekerjaan | Cakupan |
|---|---|
| Canonical calculation service | Core MVP |
| Dashboard summary | Core MVP |
| Basic Reports (arus kas, breakdown kategori) | Optional MVP |
| Minimal Settings (theme preference) | Optional MVP |

Dashboard dan Reports wajib memakai canonical calculation service yang sama.

## Phase 5 — Stabilisasi dan deployment MVP

- Security review, termasuk ownership pada seluruh endpoint.
- Accessibility review (WCAG AA).
- Performance check pada query agregasi.
- End-to-end testing alur inti.
- Backup, deployment ke VPS, dan runbook.
- Memilih penyedia email produksi berbasis SMTP dan menyiapkan SPF, DKIM, serta DMARC domain pengirim (DEC-034).

MVP selesai setelah fase ini memenuhi "Definisi selesai MVP" pada `../01-product/mvp-scope.md`.

## Post-MVP

- Budgets, Goals (Linked Account Progress).
- CSV Export, CSV Import, Recurring Transactions.
- Social login, MFA/2FA.
- Multi-currency aktif.
- AI Assistant setelah kebijakan data, akses, dan batasannya jelas.
- Native mobile application setelah web MVP tervalidasi.
