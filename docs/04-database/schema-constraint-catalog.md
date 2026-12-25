# FINORA — Schema & Constraint Catalog

## Tujuan dan ruang lingkup

Dokumen ini mengumpulkan **seluruh constraint dan index** tabel Core dan Optional MVP di satu tempat, sebagai input langsung untuk Prisma schema dan migration pertama. Dokumen ini juga memuat keputusan penyelesaian temuan sedang Final Pre-Migration Audit (M1–M5, M8–M10).

- Nama kolom dan semantiknya: `data-dictionary.md`. Business rules: `database-design.md`. Keduanya tetap menjadi rujukan; bila dokumen ini berbeda dengan keputusan APPROVED, keputusan APPROVED yang berlaku dan perbedaannya adalah inconsistency.
- Setiap item diberi status dan rujukan keputusannya. Item `P-01` sampai `P-19` disetujui sebagai satu paket pada 23 Desember 2026 (DEC-046) dan sudah diselaraskan ke data dictionary, database design, ERD, dan API docs.

Status dokumen: **APPROVED (DEC-046), IMPLEMENTED** (25 Desember 2026). Kelayakan teknisnya sudah dibuktikan spike Prisma 7 (lihat bagian hasil spike).

Implementasi: constraint yang dapat dinyatakan Prisma berada di `apps/api/prisma/schema.prisma`; CHECK, unique parsial/ekspresi, dan trigger berada di blok "SQL manual" di akhir migration `apps/api/prisma/migrations/20261225063029_init`. Setiap constraint diuji di `apps/api/test/integration/schema-constraints.spec.ts`, dan setiap penolakan diperiksa sampai nama constraint-nya.

## Konvensi umum

| Aspek | Aturan | Status |
|---|---|---|
| Primary key | `uuid` dengan `DEFAULT uuidv7()`, kecuali `hidden_categories` dan `user_settings` | APPROVED (DEC-031) |
| Aksi FK finansial | `ON DELETE RESTRICT`; `ON UPDATE NO ACTION` (default) | APPROVED (DEC-045) |
| Aksi FK non-finansial | `ON DELETE RESTRICT` juga. Penghapusan akun pengguna tidak ada di MVP, sehingga tidak ada kebutuhan `CASCADE` | APPROVED (DEC-046, P-01) |
| `currency_code` | `char(3)` + CHECK `currency_code ~ '^[A-Z]{3}$'`, default `'IDR'` | APPROVED (DEC-046, P-02) |
| Teks wajib | CHECK `btrim(kolom) <> ''` untuk `users.display_name`, `accounts.name`, `categories.name`, `reversals.reason`. Batas panjang divalidasi DTO, bukan database, agar dapat diubah tanpa migration | APPROVED (DEC-046, P-03) |
| Nominal | CHECK `amount > 0` pada `transactions`, `transfers`, `ledger_entries` | APPROVED (data dictionary, DEC-010) |
| Index FK | Tabel induk finansial tidak pernah di-hard delete, sehingga index tidak dibuat hanya demi pemeriksaan `RESTRICT`. Index dibuat bila dipakai query, atau sudah tercakup oleh unique/index lain yang diawali kolom FK tersebut | APPROVED (DEC-046, P-04, M1) |
| `updated_at` | Ada pada tabel yang barisnya dapat diubah: `users`, `accounts`, `categories`, `transactions`, `user_settings`. Tidak ada pada tabel immutable (`transfers`, `reversals`, `ledger_entries`, `idempotency_keys`, `auth_tokens`, `hidden_categories`) | APPROVED (DEC-046, P-05, M8) |

`updated_at` diisi Prisma `@updatedAt`. Update lewat raw SQL (misalnya atomic update saldo di posting service dan soft delete rekening) wajib mengisi `updated_at` secara eksplisit dengan referensi waktu request (DEC-044).

## Katalog per tabel

### users

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| UNIQUE | `email` | APPROVED (DEC-046, P-06, M10) |
| CHECK | `email = lower(btrim(email))` | APPROVED (DEC-046, P-06, M10) |
| CHECK | `btrim(display_name) <> ''` | APPROVED (DEC-046, P-03) |
| Kolom | `timezone text NOT NULL DEFAULT 'Asia/Jakarta'` | APPROVED (DEC-037) |
| CHECK | `timezone IN ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura')` | APPROVED (DEC-037) |

**M10 — email tanpa membedakan huruf besar-kecil.** Keputusan: backend menormalisasi email (`trim` + huruf kecil) sebelum menyimpan dan sebelum mencari, lalu database memakai unique biasa ditambah CHECK yang menjamin nilai sudah ternormalisasi. Hasilnya setara dengan unique `lower(email)`, tetapi bisa dinyatakan langsung di Prisma (`@unique`), tanpa expression index dan tanpa extension `citext`.

### sessions

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| FK | `user_id` → `users(id)` | APPROVED (kolom), aksi APPROVED (DEC-046, P-01) |
| UNIQUE | `token_hash` | APPROVED (data dictionary) |
| CHECK | `idle_expires_at <= absolute_expires_at` | APPROVED (DEC-046, P-07) |
| INDEX | `(user_id)`: daftar dan pencabutan session pengguna | APPROVED (DEC-046, P-04) |
| INDEX | `(idle_expires_at)`: pembersihan session kedaluwarsa. Karena idle ≤ absolute, session kedaluwarsa selalu punya `idle_expires_at` < sekarang | APPROVED (DEC-046, P-04) |

### auth_tokens

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| FK | `user_id` → `users(id)` | APPROVED (kolom), aksi APPROVED (DEC-046, P-01) |
| UNIQUE | `token_hash` | APPROVED (data dictionary) |
| INDEX | `(user_id, purpose)`: menonaktifkan token lama per tujuan | APPROVED (DEC-046, P-04) |
| INDEX | `(expires_at)`: pembersihan | APPROVED (DEC-046, P-04) |

### accounts

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| UNIQUE | `(id, user_id, currency_code)` | APPROVED (DEC-045) |
| FK | `user_id` → `users(id)` `ON DELETE RESTRICT` | APPROVED (DEC-045) |
| CHECK | `balance >= 0` | APPROVED (DEC-011) |
| CHECK | `deleted_at IS NULL OR balance = 0` | APPROVED (DEC-046, P-08) |
| CHECK | `btrim(name) <> ''` | APPROVED (DEC-046, P-03) |
| INDEX | `(user_id)`: daftar rekening pengguna | APPROVED (DEC-046, P-04) |

P-08 menegakkan DEC-032 di database: rekening soft-deleted tidak bisa bersaldo selain nol, termasuk bila ada bug di service.

### categories

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| FK | `user_id` → `users(id)` (nullable) | APPROVED (kolom), aksi APPROVED (DEC-046, P-01) |
| UNIQUE | `(id, type)`: target FK dari `transactions` | APPROVED (DEC-046, P-09, sudah diusulkan di DEC-040) |
| UNIQUE | `system_key` (nullable; banyak `NULL` diizinkan) | APPROVED (DEC-046, P-10, M3) |
| CHECK | `(user_id IS NULL) = (system_key IS NOT NULL)`: setiap system category punya `system_key`, kategori pengguna tidak | APPROVED (DEC-046, P-10, M3) |
| CHECK | `user_id IS NOT NULL OR deleted_at IS NULL`: system category tidak pernah soft-deleted | APPROVED (data dictionary, DEC-040) |
| CHECK | `btrim(name) <> ''` | APPROVED (DEC-046, P-03) |
| UNIQUE parsial | `(user_id, type, lower(name)) WHERE user_id IS NOT NULL AND deleted_at IS NULL` | APPROVED (DEC-046, P-11, M4) |
| UNIQUE parsial | `(type, lower(name)) WHERE user_id IS NULL` | APPROVED (DEC-046, P-11, M4) |
| Kolom | `updated_at timestamptz NOT NULL` | APPROVED (DEC-046, P-05, M8) |

**M4 — keunikan nama kategori.** Keputusan:
- Nama kategori pengguna unik per pengguna per `type`, tanpa membedakan huruf besar-kecil, hanya di antara kategori yang belum dihapus. Nama kategori yang sudah dihapus boleh dipakai lagi.
- Nama system category unik per `type`.
- Nama kategori pengguna yang sama dengan nama system category bertipe sama ditolak di service (tidak dapat ditegakkan constraint karena lintas baris dengan `user_id` berbeda), agar pilihan kategori tidak membingungkan. Ini berlaku juga bila system category tersebut disembunyikan.
- Backend melakukan `trim` pada nama sebelum menyimpan.
- Pelanggaran dikembalikan sebagai error code baru `CATEGORY_NAME_TAKEN` (409, DEC-027).

**M8 — `categories.updated_at`.** Nama dan ikon kategori pengguna dapat diedit (`PATCH /categories/{id}`), sehingga tabel ini membutuhkan `updated_at`. `user_settings` juga diusulkan mendapat `updated_at` dengan alasan yang sama.

### hidden_categories

| Jenis | Definisi | Status |
|---|---|---|
| PK | `(user_id, category_id)` | APPROVED (pengecualian DEC-031) |
| FK | `user_id` → `users(id)`; `category_id` → `categories(id)` | APPROVED (kolom), aksi APPROVED (DEC-046, P-01) |

Hanya system category selain "Lainnya" yang boleh disembunyikan. Keputusan: aturan ini divalidasi di service dan diuji integration test, tanpa trigger database. Aturan ini tidak memengaruhi integritas data finansial, sedangkan trigger menambah SQL manual di luar Prisma schema (P-12).

### transactions

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| UNIQUE | `(id, user_id, currency_code)` | APPROVED (DEC-045) |
| UNIQUE | `(id, user_id)`: target FK `reversals` | APPROVED (DEC-045 amandemen, P-13) |
| FK | `(account_id, user_id, currency_code)` → `accounts(id, user_id, currency_code)` `ON DELETE RESTRICT` | APPROVED (DEC-045) |
| FK | `user_id` → `users(id)` `ON DELETE RESTRICT` | APPROVED (data dictionary) |
| FK | `(category_id, type)` → `categories(id, type)` `ON DELETE RESTRICT` | APPROVED (DEC-046, P-09) |
| CHECK | `amount > 0` | APPROVED |
| INDEX | `(user_id, occurred_at DESC, created_at DESC, id DESC)`: daftar transaksi dengan pagination, dashboard, dan laporan per periode | APPROVED (DEC-046, DEC-029) |
| INDEX | `(account_id, occurred_at DESC, created_at DESC, id DESC)`: filter per rekening; juga mendukung FK | APPROVED (DEC-046, DEC-029) |
| INDEX | `(category_id)`: filter per kategori; juga mendukung FK | APPROVED (DEC-046, P-04) |

Urutan default daftar transaksi `occurred_at DESC, created_at DESC, id DESC` (DEC-029).

### transfers

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| UNIQUE | `(id, user_id, currency_code)` | APPROVED (DEC-045) |
| UNIQUE | `(id, user_id)`: target FK `reversals` | APPROVED (DEC-045 amandemen, P-13) |
| FK | `(from_account_id, user_id, currency_code)` dan `(to_account_id, user_id, currency_code)` → `accounts` `ON DELETE RESTRICT` | APPROVED (DEC-045) |
| FK | `user_id` → `users(id)` `ON DELETE RESTRICT` | APPROVED (data dictionary) |
| CHECK | `from_account_id <> to_account_id` | APPROVED (DEC-010) |
| CHECK | `amount > 0` | APPROVED |
| INDEX | `(user_id, occurred_at DESC, created_at DESC, id DESC)` | APPROVED (DEC-046, DEC-029) |
| INDEX | `(from_account_id, occurred_at DESC, created_at DESC, id DESC)`, `(to_account_id, occurred_at DESC, created_at DESC, id DESC)`: filter per rekening; juga mendukung FK | APPROVED (DEC-046, DEC-029) |

### reversals

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| UNIQUE | `(id, user_id)` | APPROVED (DEC-045) |
| UNIQUE | `transaction_id`; `transfer_id` | APPROVED (DEC-012) |
| FK | `(transaction_id, user_id)` → `transactions(id, user_id)`; `(transfer_id, user_id)` → `transfers(id, user_id)` `ON DELETE RESTRICT` | APPROVED (DEC-045) |
| CHECK | `num_nonnulls(transaction_id, transfer_id) = 1` | APPROVED (DEC-043, DEC-045) |
| CHECK | `btrim(reason) <> ''` | APPROVED (DEC-046, P-03) |

Catatan: PostgreSQL mewajibkan target FK berupa unique atau primary key dengan kolom yang sama persis. Karena FK `reversals` memakai dua kolom, `transactions` dan `transfers` memiliki unique `(id, user_id)` tambahan (APPROVED, amandemen DEC-045, P-13).

### ledger_entries

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED |
| FK | `(account_id, user_id, currency_code)` → `accounts`; `(transaction_id, user_id, currency_code)` → `transactions`; `(transfer_id, user_id, currency_code)` → `transfers`; `(reversal_id, user_id)` → `reversals`; semuanya `ON DELETE RESTRICT` | APPROVED (DEC-045) |
| CHECK | Kombinasi `entry_type`/`source_type`/`direction`/FK sumber sesuai DEC-043 | APPROVED (DEC-043) |
| CHECK | `amount > 0` | APPROVED |
| UNIQUE parsial | `(account_id) WHERE entry_type = 'OPENING_BALANCE'` | APPROVED (DEC-046, P-14, sudah diusulkan di DEC-026) |
| UNIQUE | `transaction_id` | APPROVED (DEC-046, P-14) |
| UNIQUE | `(transfer_id, direction)` | APPROVED (DEC-046, P-14) |
| UNIQUE | `(reversal_id, direction)` | APPROVED (DEC-046, P-14) |
| INDEX | `(account_id, effective_at, created_at, id)`: saldo historis dan daftar ledger per rekening (dibaca terbalik untuk `DESC`) | APPROVED (DEC-046, DEC-029) |

Unique P-14 menjamin jumlah entry per sumber: satu entry per transaksi, dua per transfer (satu `DEBIT`, satu `CREDIT`), dan satu atau dua per reversal. Unique tersebut sekaligus menjadi index pendukung FK sumber.

**Append-only.** Keputusan: trigger `BEFORE UPDATE OR DELETE` pada `ledger_entries` yang selalu menolak perubahan (P-15). Ledger adalah source of truth dan sifat append-only adalah invariant yang harus selalu benar, sehingga layak dijaga database meskipun menambah SQL manual. Trigger tidak dipasang pada tabel lain.

### idempotency_keys

| Jenis | Definisi | Status |
|---|---|---|
| PK | `id` | APPROVED (DEC-033) |
| UNIQUE | `(user_id, operation, key)` | APPROVED (DEC-033) |
| FK | `user_id` → `users(id)` | APPROVED (DEC-033), aksi APPROVED (DEC-046, P-01) |
| CHECK | `char_length(key) BETWEEN 1 AND 255` | APPROVED (DEC-046, P-16) |
| Tanpa FK | `resource_id` | APPROVED (DEC-045) |
| NOT NULL | `resource_id` (hanya respons sukses yang disimpan) | APPROVED (DEC-047) |

### user_settings

| Jenis | Definisi | Status |
|---|---|---|
| PK | `user_id`, sekaligus FK → `users(id)` | APPROVED (pengecualian DEC-031) |
| Kolom | `updated_at timestamptz NOT NULL` | APPROVED (DEC-046, P-05) |

## M2 — Konsistensi ledger dengan sumbernya

DEC-043 dan DEC-045 menjaga bentuk setiap ledger entry, tetapi tidak menjamin bahwa entry tersebut cocok dengan sumbernya. Contohnya, nominal yang sama atau rekening yang benar.

Keputusan (DEC-046, P-17): satu set **invariant query** SQL yang mengembalikan baris pelanggar (hasil kosong = konsisten). Query ini dijalankan di integration test setelah setiap skenario finansial, dan dipakai ulang oleh rekonsiliasi.

| Invariant | Isi pemeriksaan |
|---|---|
| Transaksi | Tepat satu entry: `INCOME`/`CREDIT` atau `EXPENSE`/`DEBIT` sesuai `transactions.type`; `account_id`, `amount`, `currency_code` sama; `effective_at = occurred_at` |
| Transfer | Tepat dua entry: `TRANSFER_OUT`/`DEBIT` di `from_account_id` dan `TRANSFER_IN`/`CREDIT` di `to_account_id`; `amount` sama; `effective_at = occurred_at` |
| Reversal transaksi | Tepat satu entry `REVERSAL`, arah berlawanan dengan entry asli, rekening dan `amount` sama, `effective_at = reversals.created_at` |
| Reversal transfer | Tepat dua entry `REVERSAL`: `CREDIT` di rekening asal, `DEBIT` di rekening tujuan, `amount` sama, `effective_at = reversals.created_at` |
| Opening balance | Paling banyak satu per rekening; `effective_at = accounts.created_at` |
| Saldo | `accounts.balance = SUM(CREDIT) − SUM(DEBIT)` dari seluruh ledger rekening tersebut |

Penegakan di database (deferred constraint trigger) tidak diusulkan untuk MVP: rumit, dan posting service sudah menjadi satu-satunya jalur penulisan (DEC-023).

## M3 — Seed system categories

Keputusan (DEC-046, P-10):
- Setiap system category memiliki `system_key` yang stabil dan unik. Seed melakukan upsert berdasarkan `system_key`, sehingga aman dijalankan berulang dan nama tampilan bisa diperbaiki tanpa mengubah identitas.
- Seed system categories adalah data wajib aplikasi, sehingga dijalankan di semua environment, termasuk produksi, sebagai bagian dari deployment.
- Seed tidak menulis `ledger_entries` maupun `accounts.balance` (DEC-023).

Daftar seed awal:

| `type` | `system_key` | `name` |
|---|---|---|
| `EXPENSE` | `FOOD_AND_DRINK` | Makanan & Minuman |
| `EXPENSE` | `TRANSPORTATION` | Transportasi |
| `EXPENSE` | `SHOPPING` | Belanja |
| `EXPENSE` | `BILLS_AND_UTILITIES` | Tagihan & Utilitas |
| `EXPENSE` | `HOUSING` | Tempat Tinggal |
| `EXPENSE` | `HEALTH` | Kesehatan |
| `EXPENSE` | `EDUCATION` | Pendidikan |
| `EXPENSE` | `ENTERTAINMENT` | Hiburan |
| `EXPENSE` | `OTHER_EXPENSE` | Lainnya |
| `INCOME` | `SALARY` | Gaji |
| `INCOME` | `BONUS` | Bonus |
| `INCOME` | `BUSINESS` | Usaha & Freelance |
| `INCOME` | `GIFT` | Hadiah |
| `INCOME` | `OTHER_INCOME` | Lainnya |

`OTHER_INCOME` dan `OTHER_EXPENSE` mengikuti DEC-040. Nama "Lainnya" muncul pada kedua `type`, sehingga unique nama system category memakai `(type, lower(name))`.

## M5 — Nama rekening dan kategori yang sudah dihapus pada riwayat

Masalah: respons transaksi dan transfer hanya memuat `accountId` dan `categoryId`. `GET /accounts` dan `GET /categories` tidak mengembalikan data yang sudah di-soft delete, sehingga riwayat lama tidak bisa menampilkan namanya.

Keputusan (DEC-046, P-18): respons transaksi dan transfer menyertakan ringkasan referensi.

```json
{
  "id": "0193f1a3-0a22-7c30-9d4f-5b6c7d8e9fa0",
  "account": { "id": "0193f1a2-8d11-7b20-8c3e-4a5b6c7d8e9f", "name": "Dompet", "isDeleted": true },
  "category": { "id": "0193f1a1-1111-7000-8000-000000000001", "name": "Makanan & Minuman", "isDeleted": false },
  "type": "EXPENSE",
  "amount": "50000.0000"
}
```

- Transfer menyertakan `fromAccount` dan `toAccount` dengan bentuk yang sama.
- `isDeleted` hanya bernilai `true` untuk data yang di-soft delete. Kategori tersembunyi tetap `isDeleted: false`.
- `GET /accounts/{id}` untuk rekening yang sudah dihapus tetap `404`.
- Penamaan field mengikuti DEC-028: respons tidak memuat `accountId`/`categoryId` terpisah.

## M9 — Posting ke rekening yang sudah di-soft delete

Masalah: DEC-032 melarang posting ke rekening soft-deleted, tetapi error code-nya belum ditetapkan. Kasus yang paling jelas adalah reversal transaksi lama pada rekening yang sudah dihapus.

Keputusan (DEC-046, P-19): satu error code `ACCOUNT_NOT_ACTIVE` untuk setiap operasi finansial yang menyentuh rekening soft-deleted milik pengguna:
- `accountId`, `fromAccountId`, atau `toAccountId` pada transaksi atau transfer baru.
- Reversal transaksi atau transfer yang rekeningnya sudah dihapus.
- Rekening yang dihapus bersamaan dengan request (terdeteksi posting service setelah row lock).

Status HTTP 422 (DEC-027). Rekening milik pengguna lain tetap `404 NOT_FOUND`. `GET /accounts/{id}` untuk rekening yang dihapus tetap `404`.

## Hasil spike Prisma 7 (24 Desember 2026)

Spike memakai Prisma 7.10.1 dan PostgreSQL 18.7 di luar repository. Keputusan implementasinya dicatat sebagai amandemen DEC-046.

| Konstruksi | Hasil | Cara implementasi |
|---|---|---|
| `DEFAULT uuidv7()` | Berhasil; digit versi UUID = 7 | `@default(dbgenerated("uuidv7()"))` (DEC-031) |
| Composite FK DEC-045, termasuk FK opsional dengan kolom wajib bersama | Diterima Prisma; data lintas pengguna dan lintas currency ditolak database | Prisma `fields`/`references` multi-kolom |
| Kolom `user_id`/`currency_code` dipakai beberapa relasi | Diterima | Prisma |
| Aksi `ON UPDATE` | Default Prisma `CASCADE`, bertentangan dengan DEC-045 | Wajib `onUpdate: NoAction` di setiap relasi; perubahan `currency_code` yang direferensikan lalu ditolak |
| Relasi balik `reversals` | Relasi satu-ke-satu ditolak Prisma (butuh unique `(transaction_id, user_id)`) | Ditulis satu-ke-banyak di Prisma; unique `transaction_id`/`transfer_id` di database tetap |
| FK `(category_id, type)` | Tipe yang tidak cocok ditolak | Prisma |
| CHECK constraint | Bekerja; tidak ada drift | SQL manual di migration |
| Unique parsial, termasuk `lower(name)` dan opening balance | Bekerja; tidak ada drift; perubahan tabel berikutnya tidak menghapusnya | SQL manual di migration (preview feature `partialIndexes` tidak dipakai) |
| Trigger append-only | `UPDATE` dan `DELETE` ditolak; tidak ada drift | SQL manual di migration |

Database dibangun hanya lewat file migration. `prisma db push` tidak dipakai karena tidak menjalankan SQL manual.

## Daftar keputusan

Seluruh item APPROVED 23 Desember 2026 sebagai satu paket (DEC-046; P-13 sebagai amandemen DEC-045).

| Kode | Keputusan | Temuan |
|---|---|---|
| P-01 | Semua FK non-finansial `ON DELETE RESTRICT` | M7 (lanjutan) |
| P-02 | `currency_code` = `char(3)` + CHECK format | — |
| P-03 | CHECK teks wajib tidak kosong; batas panjang di DTO | M4 |
| P-04 | Katalog index query dan aturan index FK | M1 |
| P-05 | `updated_at` pada tabel yang dapat diubah, termasuk `categories` dan `user_settings` | M8 |
| P-06 | Email dinormalisasi + unique + CHECK | M10 |
| P-07 | CHECK `idle_expires_at <= absolute_expires_at` | — |
| P-08 | CHECK `deleted_at IS NULL OR balance = 0` pada `accounts` | — |
| P-09 | Composite FK `(category_id, type)` → `categories(id, type)` | — |
| P-10 | `system_key` wajib untuk semua system category; seed upsert; daftar seed awal | M3 |
| P-11 | Keunikan nama kategori dan error `CATEGORY_NAME_TAKEN` | M4 |
| P-12 | Aturan hidden category hanya di service, tanpa trigger | — |
| P-13 | Unique `(id, user_id)` tambahan pada `transactions` dan `transfers` untuk FK `reversals`: **APPROVED** 23 Desember 2026 (amandemen DEC-045) | Konsistensi DEC-045 |
| P-14 | Unique jumlah entry per sumber dan index saldo historis pada `ledger_entries` | M1 |
| P-15 | Trigger append-only pada `ledger_entries` | — |
| P-16 | CHECK panjang `idempotency_keys.key` | — |
| P-17 | Invariant query ledger ↔ sumber untuk test dan rekonsiliasi | M2, m5 |
| P-18 | Ringkasan rekening/kategori (termasuk yang dihapus) di respons transaksi dan transfer | M5 |
| P-19 | Error code `ACCOUNT_NOT_ACTIVE` | M9 |

Masih terbuka di luar dokumen ini:
- Tidak ada. Sisa DEC-033 diselesaikan DEC-047 (nilai `operation`, pemilik tabel, dan hanya respons sukses yang disimpan); header yang hilang → `400 VALIDATION_ERROR` (DEC-027).
