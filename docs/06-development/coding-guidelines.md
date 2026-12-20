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

## Primary key (DEC-031)

- Primary key tabel utama di Prisma schema ditulis `id String @id @default(dbgenerated("uuidv7()")) @db.Uuid`. Foreign key ditulis `String @db.Uuid`.
- Database adalah satu-satunya generator UUID. Jangan pakai `@default(uuid())`, `@default(uuid(7))`, `crypto.randomUUID()`, library `uuid`, atau fallback generator lain di aplikasi.
- Jangan mengirim `id` saat insert, termasuk di raw SQL, seed, dan test fixture; pakai ID yang dikembalikan database.
- Error dilempar sebagai error domain dengan `code` stabil dan dipetakan ke RFC 9457 oleh satu exception filter.

## Data keuangan

- Nominal finansial (DEC-030):
  - Database: `NUMERIC(19,4)`; jangan pakai `FLOAT`, `REAL`, atau `DOUBLE PRECISION`.
  - Backend: `Prisma.Decimal` untuk semua aritmetika dan perbandingan; jangan konversi ke `number` (`Number()`, `parseFloat`, `toNumber()`, operator unary `+`).
  - Validasi di backend: string desimal tanpa notasi eksponensial, maksimum 15 digit integer dan 4 digit desimal; tolak `NaN`/`Infinity`; jangan membulatkan input diam-diam.
  - Response: serialisasi nominal sebagai string empat desimal.
  - Frontend: nominal tetap string; tidak ada kalkulasi uang dengan `number`; formatting hanya untuk tampilan.
- Simpan `amount` sebagai nilai positif; arah ditentukan oleh `type` atau `direction`.
- Setiap perubahan saldo menulis ledger entry dan memperbarui `accounts.balance` dalam database transaction yang sama.
- Accounts posting service (DEC-023):
  - Satu-satunya kode yang boleh menulis `ledger_entries` dan `accounts.balance`. Modul lain dilarang menulisnya langsung lewat Prisma client, repository sendiri, atau raw SQL.
  - Kontrak: menerima `Prisma.TransactionClient` dari pemanggil dan satu batch posting; tidak memanggil `$transaction` sendiri dan tidak membuka nested transaction independen.
  - Mengunci rekening dalam urutan `id`, memvalidasi ownership, status aktif, currency, dan saldo aktual, lalu menulis ledger dan saldo.
  - Transfer dan transfer reversal mengirim debit dan credit dalam satu panggilan batch.
  - Arah dependensi Transactions → Accounts; Accounts tidak mengimpor Transactions.
  - Test integrasi memastikan tidak ada jalur lain yang mengubah saldo.
- Kategori transaksi (DEC-040):
  - `transactions.category_id` wajib; jangan menerapkan `NOT NULL` kategori pada `ledger_entries` atau `transfers`.
  - Validasi di backend: kategori system atau milik pengguna, tidak tersembunyi, tidak soft-deleted, dan tipenya sama dengan `type` transaksi. Berlaku untuk create dan edit (DEC-024).
  - Kenali "Lainnya" dari penanda (`system_key`, PROPOSED), bukan dari nama. Tolak hide dan delete untuk "Lainnya".
  - Test: income dengan kategori expense ditolak; kategori tersembunyi/soft-deleted ditolak untuk transaksi baru; transaksi lama tetap mereferensikan kategori yang dihapus; "Lainnya" tidak dapat disembunyikan.
- Soft delete rekening (DEC-032):
  - Periksa saldo dari `accounts.balance` dalam operasi yang aman terhadap concurrency (atomic conditional update atau row lock); tolak dengan `ACCOUNT_BALANCE_NOT_ZERO` bila bukan nol.
  - Jangan menghapus ledger entries dan jangan mengubah `accounts.balance` langsung untuk memenuhi syarat penghapusan.
  - Posting service menolak posting ke rekening soft-deleted.
  - Test: soft delete ditolak bila saldo bukan nol; soft delete dan posting bersamaan tidak dapat sama-sama berhasil; posting ke rekening soft-deleted ditolak; rekonsiliasi tetap menyertakan ledger rekening soft-deleted.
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
