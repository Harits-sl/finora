# FINORA — Coding Guidelines

## Tujuan dan ruang lingkup

Pedoman penulisan kode lintas aplikasi di monorepo FINORA (DEC-007). Aturan tooling (formatter, linter, test framework) menunggu DEC-036.

## Prinsip umum

- Modular architecture, separation of concerns, single responsibility.
- Business rules eksplisit dan dapat diuji.
- Type safety dengan TypeScript di seluruh repository.
- Secure-by-default.
- Hindari abstraksi yang tidak perlu dan overengineering spekulatif (YAGNI); fitur Post-MVP tidak diimplementasikan lebih dulu.
- Hindari duplikasi aturan bisnis (DRY). Perhitungan keuangan hanya ditulis sekali, mengikuti canonical business calculations di `../03-architecture/module-architecture.md`.
- Jangan menambahkan dependency tanpa alasan; jangan membuat utility atau abstraksi duplikat.
- Perbaiki root cause; jangan menutupi masalah desain dengan workaround.
- Jangan menyimpan secret atau data pribadi di repository.

## Batas aplikasi

- `apps/api` (NestJS) adalah satu-satunya tempat business logic dan akses database.
- `apps/web` (Next.js) tidak mengimpor Prisma dan tidak mengakses PostgreSQL; seluruh data lewat REST API.
- `packages/contracts` hanya berisi kontrak API; `packages/shared` hanya utilitas yang benar-benar dipakai bersama.

## Lapisan di `apps/api`

- Controller hanya menangani HTTP concerns.
- Service memegang business rules, ownership check, dan batas database transaction.
- Repository hanya menangani persistence.
- Request DTO dan Response DTO terpisah; entity database tidak dikembalikan langsung.
- Error dilempar sebagai error domain dengan `code` stabil dan dipetakan ke RFC 9457 oleh satu exception filter.

## Data keuangan

- Jangan gunakan floating point untuk nominal; gunakan tipe desimal presisi tetap (DEC-030).
- Simpan `amount` sebagai nilai positif; arah ditentukan oleh `type` atau `direction`.
- Setiap perubahan saldo menulis ledger entry dan memperbarui `accounts.balance` dalam database transaction yang sama.
- Validasi saldo tidak negatif harus aman terhadap concurrency (locking atau atomic conditional update).
- Jangan pernah menghapus atau meng-update transaksi, transfer, reversal, atau ledger entry secara langsung.
- Jangan mencampur `currency_code` dalam perhitungan.
- Ambil identitas pengguna dari session, tidak pernah dari payload.
- Jangan menulis nominal atau kredensial ke log.
- Invariant yang harus selalu benar dijaga oleh database constraint.

## Testing

Wajib menguji:
- Business rules.
- Ownership isolation antar pengguna.
- Atomicity transaksi database (rollback saat salah satu langkah gagal).
- Idempotency transfer.
- Concurrency pada pembaruan saldo.
- Constraint reversal (tidak dapat direversal dua kali).

Perilaku spesifik PostgreSQL diuji dengan integration test terhadap PostgreSQL, bukan mock. Jangan membuat test yang hanya meniru implementasi tanpa memverifikasi behavior.

## Quality gates

Sebelum merge:
- Lint dan formatter lulus (tooling mengikuti DEC-036).
- Type check dan build lulus.
- Test relevan lulus.
- Migration diperiksa.
- OpenAPI contract selaras dengan implementasi.
- Tidak ada secret dalam perubahan.
- Dokumentasi diperbarui bila kontrak atau perilaku berubah.
