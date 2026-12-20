# FINORA — Development Roadmap

## Tujuan dan ruang lingkup

Dokumen ini menyusun **urutan kerja** yang disarankan, bukan komitmen tanggal. Isi tiap fase mengikuti `../01-product/mvp-scope.md` (DEC-008); bila cakupan berubah, kedua dokumen diperbarui bersamaan. Urutan prioritas mengikuti Project Final Rules §18.

## Phase 0 — Dokumentasi dan desain teknis

| Pekerjaan | Status |
|---|---|
| Final Consistency Review seluruh dokumentasi | Selesai 20 Desember 2026 |
| Penyelarasan ADR dan dokumen turunan dengan Project Final Rules | Selesai 20 Desember 2026 |
| Keputusan OPEN yang memengaruhi migration pertama: DEC-023, DEC-024, DEC-025, DEC-026, DEC-030, DEC-031, DEC-032, DEC-040 | Belum |
| Keputusan OPEN yang memengaruhi API contract: DEC-027, DEC-028, DEC-029, DEC-033, DEC-035 | Belum |
| Finalisasi Implementation Blueprint | Belum |
| Finalisasi database schema (Prisma) dan API contract | Belum |
| Keputusan tooling: DEC-034, DEC-036 | Belum |

Coding fitur tidak dimulai sebelum keputusan dan dokumen yang menjadi dependensinya cukup matang.

## Phase 1 — Repository dan fondasi teknis

- Setup monorepo: `apps/web`, `apps/api`, `packages/contracts`, `packages/shared`.
- Setup PostgreSQL, Prisma 7, dan migration awal.
- Error handling RFC 9457, validasi DTO, OpenAPI.
- CI dengan lint, type check, build, dan test (termasuk integration test PostgreSQL).

## Phase 2 — Authentication (Core MVP)

- Registrasi, verifikasi email, login, logout, password reset, change password.
- Session cookie dengan idle/absolute timeout, daftar dan pencabutan session.
- CSRF protection dan rate limiting.
- Uji ownership isolation sebagai pola dasar seluruh modul.

## Phase 3 — Core finance (Core MVP)

- Accounts dengan stored balance dan ledger.
- Categories hybrid (system + user, hide, soft delete).
- Transactions dan reversal.
- Transfers dengan idempotency dan transfer reversal.
- Rekonsiliasi saldo dari ledger.
- Test atomicity, idempotency, concurrency, dan constraint reversal.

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

MVP selesai setelah fase ini memenuhi "Definisi selesai MVP" pada `../01-product/mvp-scope.md`.

## Post-MVP

- Budgets, Goals (Linked Account Progress).
- CSV Export, CSV Import, Recurring Transactions.
- Social login, MFA/2FA.
- Multi-currency aktif.
- AI Assistant setelah kebijakan data, akses, dan batasannya jelas.
- Native mobile application setelah web MVP tervalidasi.
