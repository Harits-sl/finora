# FINORA — Coding Guidelines

## Tujuan dan ruang lingkup

Pedoman penulisan kode lintas aplikasi di monorepo FINORA (DEC-007). Tooling mengikuti DEC-036: ESLint (typescript-eslint), Prettier, Vitest, TypeScript `strict`.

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

## Ownership di database (DEC-045)

- Relasi Prisma ke `accounts`, `transactions`, `transfers`, dan `reversals` memakai composite `fields`/`references` sesuai DEC-045, dengan `@@unique` yang cocok di model induk dan `onDelete: Restrict`.
- Composite FK tidak menggantikan validasi service: ownership tetap diperiksa di service agar error yang dikembalikan jelas (`404`, `CURRENCY_MISMATCH`), bukan pelanggaran constraint mentah.
- Test integrasi: insert lintas pengguna dan lintas currency ditolak database; penghapusan baris induk finansial ditolak; perubahan `accounts.currency_code` yang direferensikan ditolak.

## Schema dan migration (DEC-046)

- Constraint dan index mengikuti `docs/04-database/schema-constraint-catalog.md`.
- Penamaan (DEC-028): model Prisma `PascalCase` tunggal dengan `@@map("snake_case_jamak")`; field `camelCase` dengan `@map("snake_case")`. DTO dan tipe `packages/contracts` memakai nama `camelCase` yang sama.
- CHECK, index parsial (termasuk opening balance), expression index, dan trigger ditulis sebagai SQL manual di file migration (`prisma migrate dev --create-only`, lalu tambahkan SQL). Setiap blok SQL manual diberi komentar yang merujuk ke catalog. Preview feature `partialIndexes` tidak dipakai.
- Database dibangun hanya lewat file migration: `migrate dev`, `migrate reset`, dan `migrate deploy`. Jangan memakai `prisma db push`, karena melewati SQL manual.
- Setiap relasi menulis `onDelete: Restrict, onUpdate: NoAction` secara eksplisit; default Prisma `ON UPDATE CASCADE` bertentangan dengan DEC-045.
- Relasi balik `reversals` pada model `Transaction` dan `Transfer` ditulis `Reversal[]` (Prisma menolak relasi satu-ke-satu di sini); unique di database tetap menjamin paling banyak satu reversal.
- Setelah membuat migration, jalankan `migrate dev` sekali lagi: hasilnya harus migration kosong (tidak ada drift).
- Update lewat raw SQL wajib mengisi `updated_at` dengan referensi waktu request (DEC-044).
- Email dinormalisasi (`trim` + huruf kecil) di satu fungsi bersama sebelum disimpan dan dicari.
- Seed system categories melakukan upsert berdasarkan `system_key` dan aman dijalankan ulang.

## Idempotency (DEC-033)

- `POST /accounts`, `POST /transactions`, dan `POST /transfers` wajib memakai `Idempotency-Key`. Reversal dan `PATCH` tidak.
- Normalisasi payload sebelum menghitung `request_hash`, agar urutan field atau format setara tidak menghasilkan hash berbeda.
- Tulis idempotency record di database transaction yang sama dengan perubahan bisnis; simpan `response_status` dan `response_body` pertama. Jangan menulis record sukses untuk operasi yang rollback.
- Pakai `IdempotencyService.execute()` dan decorator `@IdempotencyKey()` dari `apps/api/src/common/idempotency/`; jangan membuat mekanisme idempotency sendiri. Pekerjaan bisnis dijalankan di dalam callback dengan `tx` yang diberikan service.
- Request bersamaan dengan key yang sama diserialisasi advisory lock transaction-level, sehingga request berikutnya membaca record pemenang lalu replay atau `409 IDEMPOTENCY_KEY_REUSED`, tanpa mengeksekusi operasi. Unique `(user_id, operation, key)` tetap menjadi pengaman terakhir.
- Jangan mencatat `response_body` ke log.
- Test: replay key + payload sama tidak membuat data baru; payload berbeda → `409`; dua request bersamaan hanya membuat satu resource; operasi yang rollback dapat dicoba ulang.

## Waktu (DEC-044)

- Ambil **satu** referensi waktu server per request (misalnya di awal use case) dan pakai nilai itu untuk validasi `occurredAt`, nilai default `occurredAt`, `reversals.created_at`, dan `effective_at` entry `REVERSAL`. Jangan memanggil `new Date()` atau `now()` berulang dalam satu operasi.
- Bandingkan instant waktu, bukan string tanggal lokal. Tolak `occurredAt` yang melewati referensi waktu request.
- Jangan memakai CHECK constraint berbasis `now()`.
- Simpan semua waktu sebagai `TIMESTAMPTZ`; konversi ke zona waktu pengguna hanya untuk tampilan dan batas periode.
- Batas periode (DEC-037) dihitung oleh **satu** fungsi canonical di backend dari tanggal lokal dan `users.timezone` menjadi `[start, end)`. Dashboard dan Reports wajib memakai fungsi yang sama. Query memakai `occurred_at >= :start AND occurred_at < :end`; pengelompokan memakai `AT TIME ZONE :tz`; minggu dimulai Senin.
- Test batas periode: transaksi 00.30 WIB tanggal 1 masuk periode tanggal 1, bukan hari sebelumnya; hasil berbeda sesuai WIB, WITA, dan WIT.
- Test: `occurredAt` masa depan ditolak untuk income, expense, dan transfer; tanpa `occurredAt` terisi waktu server; backdated diterima; reversal menolak input waktu; `reversals.created_at` sama dengan `effective_at` entry `REVERSAL`.

## Enum (DEC-042)

- Nilai enum di PostgreSQL, Prisma schema, dan JSON API ditulis UPPER_SNAKE_CASE, misalnya `INCOME`, `DEBIT`, `OPENING_BALANCE`, `E_WALLET`.
- Jangan membuat mapping nilai enum (misalnya lowercase ↔ uppercase) di DTO, serializer, maupun `apps/web`. Request dan response memakai nilai yang sama.
- Label di UI memakai bahasa Indonesia dari tabel label di `apps/web`; nilai enum tidak ditampilkan ke pengguna.
- Enum baru wajib mengikuti konvensi ini.
- `accounts.type` (DEC-038): `CASH`, `BANK`, `E_WALLET`, `OTHER`, satu enum yang sama di PostgreSQL, Prisma, dan kontrak API. Jangan menambahkan logika saldo yang berbeda per tipe. Tipe baru hanya lewat perubahan schema dan ADR.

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
  - `entry_type`/`source_type` mengikuti tabel kombinasi DEC-043; posting service memvalidasi kecocokan entry dengan entitas sumbernya. Test: kombinasi di luar tabel ditolak database; entry `REVERSAL` satu operasi merujuk `reversal_id` yang sama.
  - Arah dependensi Transactions → Accounts; Accounts tidak mengimpor Transactions.
  - Test integrasi memastikan tidak ada jalur lain yang mengubah saldo.
- Kategori transaksi (DEC-040):
  - `transactions.category_id` wajib; jangan menerapkan `NOT NULL` kategori pada `ledger_entries` atau `transfers`.
  - Validasi di backend: kategori system atau milik pengguna, tidak tersembunyi, tidak soft-deleted, dan tipenya sama dengan `type` transaksi. Berlaku untuk create dan edit (DEC-024).
  - Kenali "Lainnya" dari penanda (`system_key`, DEC-046), bukan dari nama. Tolak hide dan delete untuk "Lainnya".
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
- Idempotency pembuatan rekening, transaksi, dan transfer (DEC-033).
- Concurrency pada pembaruan saldo.
- Constraint reversal (tidak dapat direversal dua kali).
- Invariant query ledger ↔ sumber setelah setiap skenario finansial (DEC-046).
- Constraint database dari Schema & Constraint Catalog: setiap CHECK, unique, dan trigger append-only benar-benar menolak data yang melanggar (DEC-046).

Perilaku spesifik PostgreSQL diuji dengan integration test terhadap PostgreSQL, bukan mock. Jangan membuat test yang hanya meniru implementasi tanpa memverifikasi behavior.

## Quality gates

Sebelum merge:
- ESLint dan Prettier lulus (DEC-036); CI GitHub Actions menegakkan seluruh quality gate.
- Type check dan build lulus.
- Test relevan lulus.
- Migration diperiksa.
- OpenAPI contract selaras dengan implementasi.
- Tidak ada secret dalam perubahan.
- Dokumentasi diperbarui bila kontrak atau perilaku berubah.
