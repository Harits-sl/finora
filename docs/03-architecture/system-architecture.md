# FINORA — System Architecture

## Tujuan dan ruang lingkup

Dokumen ini menjelaskan arsitektur sistem FINORA pada tingkat aplikasi dan lapisan: siapa memanggil siapa, di mana aturan bisnis berada, dan di mana keamanan ditegakkan. Daftar dan tanggung jawab modul dirinci di `module-architecture.md`.

## Keputusan saat ini

| Aspek | Status | Rujukan |
|---|---|---|
| Arsitektur modular | APPROVED | DEC-001 |
| Web-first, native mobile Post-MVP | APPROVED | DEC-003 |
| Modular Monorepo — Two Applications | APPROVED | DEC-007 |
| REST API `/api/v1`, session cookie | APPROVED | DEC-009, DEC-018 |
| Hybrid Stored Balance + Ledger | APPROVED | DEC-011 |

## Prinsip arsitektur

1. Pisahkan domain berdasarkan tanggung jawab; larang circular dependency.
2. Business logic hanya di NestJS (`apps/api`). Frontend tidak memiliki aturan bisnis dan tidak mengakses database.
3. Kontrak API eksplisit melalui OpenAPI dan `packages/contracts`.
4. Autentikasi, otorisasi, dan isolasi data per pengguna ditegakkan di server.
5. Satu set canonical business calculations untuk Dashboard dan Reports.
6. Invariant yang harus selalu benar dijaga oleh database constraint, bukan hanya kode aplikasi.
7. Sistem mudah diuji, termasuk integration test berbasis PostgreSQL.

## Gambaran konseptual

```mermaid
flowchart TD
    Browser[Browser]
    Web[apps/web — Next.js]
    API[apps/api — NestJS REST /api/v1]
    Guard[Session, CSRF, Rate Limit Guards]
    Domain[Modul domain lain: Authentication, Settings]
    Tx[Transactions: transaksi, reversal, transfer, kategori]
    Acc[Accounts: rekening, posting service, ledger, saldo]
    Calc[Canonical Calculation Service]
    Read[Dashboard dan Reports]
    DB[(PostgreSQL 18 via Prisma 7)]

    Browser --> Web
    Browser --> API
    Web --> API
    API --> Guard
    Guard --> Domain
    Guard --> Tx
    Guard --> Acc
    Tx -->|posting| Acc
    Guard --> Read
    Read --> Calc
    Domain --> DB
    Tx --> DB
    Acc --> DB
    Calc --> DB
```

Catatan diagram:

- Dua proses runtime terpisah: `apps/web` dan `apps/api`. Keduanya berbagi kontrak dari `packages/contracts`.
- Same-origin (DEC-047): browser hanya berbicara dengan satu origin. Di produksi, reverse proxy VPS meneruskan `/api/*` ke `apps/api`; di development, Next.js `rewrites` meneruskan `/api/v1/*`. Proxy tidak berisi business logic.
- Setiap request melewati pemeriksaan session dan otorisasi sebelum menyentuh domain.
- Dashboard dan Reports membaca melalui canonical calculation service.
- Transactions memanggil Accounts posting service untuk setiap perubahan saldo (DEC-023). Hanya Accounts yang menulis `ledger_entries` dan `accounts.balance`.
- AI Assistant (Post-MVP) tidak digambarkan.

## Batas tanggung jawab

| Lapisan | Tanggung jawab | Bukan tanggung jawabnya |
|---|---|---|
| `apps/web` | Rendering, interaksi, validasi untuk pengalaman pengguna | Business rule, otorisasi, akses database |
| Controller (NestJS) | HTTP concerns: routing, DTO validation, mapping response | Business rule |
| Service / domain | Business rules, ownership, orkestrasi database transaction | Detail HTTP |
| Repository | Persistence melalui Prisma | Keputusan bisnis |
| PostgreSQL 18 | Constraint integritas (FK, unique, check), transaksi, locking, generation UUID v7 lewat `uuidv7()` | DEC-031 |
| Infrastructure | Logging, konfigurasi, email | Logika domain |

## Integritas data finansial

- Setiap operasi yang mengubah saldo (transaksi, reversal, transfer, opening balance) berjalan dalam satu database transaction yang menulis ledger entry dan memperbarui `accounts.balance` secara atomik, hanya melalui Accounts posting service (DEC-023).
- Validasi saldo tidak negatif harus aman terhadap request bersamaan (row locking atau atomic conditional update).
- Pembuatan rekening, transaksi, dan transfer memakai idempotency key yang disimpan di tabel `idempotency_keys` dalam database transaction yang sama dengan operasinya (DEC-033).
- Detail aturan ada di `../04-database/database-design.md`.

## Keamanan tingkat arsitektur

- Session berbasis secure cookie; seluruh endpoint privat memerlukan session valid.
- CSRF protection untuk request yang mengubah state.
- Rate limiting sejak MVP tanpa Redis: `@nestjs/throttler` in-memory untuk satu proses API; harus dipindah ke penyimpanan bersama bila API dijalankan lebih dari satu instance (DEC-047).
- Password di-hash dengan Argon2id.
- Identitas pengguna diambil dari session; `user_id` tidak pernah dipercaya dari request.
- Pemeriksaan ownership dilakukan pada setiap operasi baca maupun tulis.
- Log tidak memuat detail finansial sensitif atau kredensial.

Detail kontrak keamanan per endpoint ada di `../05-api/api-overview.md` dan `../05-api/api-endpoints.md`.
