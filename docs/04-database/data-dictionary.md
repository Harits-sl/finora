# FINORA — Data Dictionary (Draft)

## Tujuan dan ruang lingkup

Dokumen ini adalah rujukan **nama kolom database** dan semantiknya. Nama di sini dipakai apa adanya oleh `erd.md`. Nama field pada API dan Prisma memakai `camelCase` yang dipetakan ke kolom ini lewat `@map` (DEC-028). Business rules ada di `database-design.md`. Katalog constraint dan index lengkap ada di `schema-constraint-catalog.md` (DEC-046).

Status: **IMPLEMENTED** (25 Desember 2026) di `apps/api/prisma/schema.prisma` dan migration `apps/api/prisma/migrations/20261225063029_init`. Seluruh kolom di dokumen ini sama persis dengan database hasil migration (diperiksa otomatis). Bagian Post-MVP (budgets, goals) tetap rancangan dan belum diimplementasikan.

Konvensi tipe:
- `uuid`: UUID v7, tipe native PostgreSQL (DEC-019). Primary key tabel utama memakai `DEFAULT uuidv7()` dari PostgreSQL 18; aplikasi tidak membuat UUID (DEC-031). Foreign key bertipe `uuid` tanpa default.
- `numeric(19,4)`: PostgreSQL `NUMERIC(19,4)` untuk semua kolom nominal finansial, maksimum 15 digit integer dan 4 digit desimal (DEC-030). Bukan `FLOAT`/`REAL`/`DOUBLE PRECISION`, dan bukan tipe `money` PostgreSQL.
- `timestamptz`: PostgreSQL `TIMESTAMPTZ`, menyimpan instant waktu. Semua kolom waktu memakai tipe ini (DEC-044).
- `currency_code`: kode ISO 4217 tiga huruf, tipe `char(3)` dengan CHECK `^[A-Z]{3}$`, default `IDR` (DEC-013, DEC-046).
- `enum`: nilai ditulis UPPER_SNAKE_CASE, sama persis di PostgreSQL, Prisma, dan JSON API (DEC-042). Nama tipe enum di PostgreSQL memakai `snake_case` (misalnya `transaction_type`, `ledger_entry_type`), sedangkan nama enum di Prisma memakai `PascalCase` (`TransactionType`) dengan `@@map`.
- `string`: PostgreSQL `text`. Batas panjang divalidasi DTO, bukan database (DEC-046 P-03), kecuali `idempotency_keys.key`.
- Kolom `created_at` memakai `DEFAULT CURRENT_TIMESTAMP`; `updated_at` diisi Prisma `@updatedAt` (tanpa default database) atau diisi eksplisit pada raw SQL (DEC-044).

## Ringkasan entitas

| Entitas | Tabel | Modul pemilik | Cakupan |
|---|---|---|---|
| User | `users` | Authentication | Core |
| Session | `sessions` | Authentication | Core |
| AuthToken | `auth_tokens` | Authentication | Core |
| Account | `accounts` | Accounts | Core |
| Category | `categories` | Transactions | Core |
| HiddenCategory | `hidden_categories` | Transactions | Core |
| Transaction | `transactions` | Transactions | Core |
| Transfer | `transfers` | Transactions (DEC-023) | Core |
| Reversal | `reversals` | Transactions (DEC-023) | Core |
| LedgerEntry | `ledger_entries` | Accounts; ditulis hanya lewat posting service (DEC-023) | Core |
| IdempotencyKey | `idempotency_keys` | Infrastruktur bersama `apps/api/src/common/idempotency` (DEC-047) | Core |
| UserSetting | `user_settings` | Settings | Optional |
| Budget, BudgetItem | `budgets`, `budget_items` | Budgets | Post-MVP |
| Goal, GoalAccount | `goals`, `goal_accounts` | Goals | Post-MVP |

## Detail kolom

### users

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `email` | string | ya | Unik. Backend menormalisasi (`trim`, Unicode NFC, huruf kecil) sebelum menyimpan dan mencari (DEC-055); CHECK `email = lower(btrim(email))` (DEC-046) |
| `display_name` | string | ya | Nama tampilan |
| `password_hash` | string | ya | Argon2id; tidak pernah dikembalikan ke klien |
| `email_verified_at` | timestamptz | tidak | Kosong bila belum terverifikasi; login ditolak selama kosong. Diisi oleh konfirmasi verifikasi atau penyelesaian password reset (DEC-035) |
| `timezone` | string | ya | Nama zona IANA; default `Asia/Jakarta`; CHECK nilai `Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`. Dasar tampilan waktu dan batas periode (DEC-037) |
| `created_at` | timestamptz | ya | — |
| `updated_at` | timestamptz | ya | — |

### sessions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK; dipakai untuk mencabut session tertentu |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `token_hash` | string | ya | Unik; hash token cookie |
| `user_agent` | string | tidak | Untuk menampilkan perangkat |
| `created_at` | timestamptz | ya | — |
| `last_activity_at` | timestamptz | ya | Diperbarui oleh aktivitas |
| `idle_expires_at` | timestamptz | ya | `last_activity_at` + 7 hari, maksimal `absolute_expires_at` |
| `absolute_expires_at` | timestamptz | ya | `created_at` + 30 hari |
| `revoked_at` | timestamptz | tidak | Diisi saat logout atau pencabutan; baris boleh di-hard delete |

CHECK: `idle_expires_at <= absolute_expires_at` (DEC-046).

### auth_tokens

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | — |
| `purpose` | enum `EMAIL_VERIFICATION` \| `PASSWORD_RESET` | ya | — |
| `token_hash` | string | ya | Unik |
| `expires_at` | timestamptz | ya | Verifikasi email 24 jam, password reset 1 jam (DEC-047) |
| `email` | string | ya | Alamat tujuan tautan; tautan hanya berlaku untuk alamat ini (DEC-055) |
| `fingerprint` | string | tidak | Token reset: hash dari password hash saat tautan dibuat, sehingga tautan batal bila password berubah (DEC-055) |
| `created_at` | timestamptz | ya | — |

### accounts

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `name` | string | ya | Nama rekening |
| `type` | enum `CASH` \| `BANK` \| `E_WALLET` \| `OTHER` | ya | Tipe rekening (DEC-038); hanya untuk label dan tampilan, tidak memengaruhi aturan saldo |
| `currency_code` | currency_code | ya | Default `IDR`; tidak dapat diubah selama direferensikan transaksi, transfer, atau ledger entry (DEC-045) |
| `balance` | numeric(19,4) | ya | Stored balance; check `>= 0`; hanya berubah bersama ledger entry, dan hanya oleh Accounts posting service (DEC-023) |
| `created_at` | timestamptz | ya | — |
| `updated_at` | timestamptz | ya | — |
| `deleted_at` | timestamptz | tidak | Soft delete; hanya boleh diisi bila `balance` = 0 (DEC-032). Rekening dengan nilai ini tidak menerima posting ledger baru (`ACCOUNT_NOT_ACTIVE`, DEC-046) |

Unique: `(id, user_id, currency_code)` sebagai target composite FK (DEC-045). CHECK (DEC-046): `deleted_at IS NULL OR balance = 0`; `btrim(name) <> ''`.

Saldo awal dicatat sebagai ledger entry `OPENING_BALANCE` saat rekening dibuat, bukan sebagai kolom terpisah (DEC-026). `accounts.balance` diinisialisasi dengan saldo awal dalam database transaction yang sama.

### categories

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | tidak | Kosong = system category; terisi = user-created category |
| `name` | string | ya | Tidak boleh kosong. Unik tanpa membedakan huruf besar-kecil: per pengguna per `type` di antara kategori yang belum dihapus, dan antar system category per `type`. Nama kategori pengguna yang sama dengan system category bertipe sama ditolak service dengan `CATEGORY_NAME_TAKEN` (DEC-046) |
| `type` | enum `INCOME` \| `EXPENSE` | ya | Harus cocok dengan `transactions.type` (DEC-040) |
| `system_key` | string | tidak | Wajib untuk system category dan kosong untuk kategori pengguna (CHECK); unique; kunci upsert seed. Termasuk `OTHER_INCOME` dan `OTHER_EXPENSE` ("Lainnya", DEC-040). Daftar seed di `schema-constraint-catalog.md` (DEC-046) |
| `icon` | string | tidak | Nama ikon dari daftar `CATEGORY_ICONS` (DEC-054); divalidasi API. Kosong untuk system category |
| `created_at` | timestamptz | ya | — |
| `updated_at` | timestamptz | ya | Diperbarui saat kategori pengguna diedit (DEC-046) |
| `deleted_at` | timestamptz | tidak | Soft delete; hanya untuk user-created category (check: system category selalu kosong) |

Unique: `(id, type)` sebagai target FK `transactions (category_id, type)` (DEC-046).

### hidden_categories

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `user_id` | uuid (FK → `users.id`) | ya | PK bagian 1 |
| `category_id` | uuid (FK → `categories.id`) | ya | PK bagian 2; hanya system category, bukan "Lainnya" (DEC-040); divalidasi service (DEC-046) |
| `created_at` | timestamptz | ya | — |

Tabel penghubung memakai composite PK, bukan UUID v7, karena tidak memiliki identitas sendiri. Pengecualian ini dicatat sesuai aturan primary key.

### transactions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `account_id` | uuid (FK → `accounts.id`) | ya | Milik user yang sama |
| `category_id` | uuid (FK → `categories.id`) | ya (`NOT NULL`, DEC-040) | System category atau milik pengguna; tipe sama dengan `type`; untuk transaksi baru harus tidak tersembunyi dan tidak soft-deleted. Transaksi lama tetap mempertahankan referensinya |
| `type` | enum `INCOME` \| `EXPENSE` | ya | Dasar agregasi pemasukan/pengeluaran |
| `amount` | numeric(19,4) | ya | Selalu > 0; arah ditentukan `type` |
| `currency_code` | currency_code | ya | Sama dengan `accounts.currency_code` |
| `note` | string | tidak | Catatan bebas |
| `occurred_at` | timestamptz | ya (`NOT NULL`) | Waktu kejadian menurut pengguna; dasar periode laporan dan `effective_at` ledger entry-nya (DEC-041). Tidak boleh melewati waktu server saat dicatat; bila tidak dikirim API, diisi waktu server (DEC-044) |
| `created_at` | timestamptz | ya | Waktu pencatatan ke sistem |
| `updated_at` | timestamptz | ya | Diperbarui saat `note` atau `category_id` diedit (DEC-024) |

Unique: `(id, user_id, currency_code)` dan `(id, user_id)` (target FK `reversals`). Composite FK: `(account_id, user_id, currency_code)` → `accounts`, `ON DELETE RESTRICT` (DEC-045); `(category_id, type)` → `categories (id, type)`, `ON DELETE RESTRICT` (DEC-046).

Tidak ada `deleted_at`: transaksi tidak dihapus (DEC-012). Hanya `note`, `category_id`, dan `updated_at` yang boleh berubah setelah dibuat, dan hanya selama transaksi belum direversal (DEC-024).

### transfers

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `from_account_id` | uuid (FK → `accounts.id`) | ya | Didebit |
| `to_account_id` | uuid (FK → `accounts.id`) | ya | Dikredit; check ≠ `from_account_id` |
| `amount` | numeric(19,4) | ya | > 0 |
| `currency_code` | currency_code | ya | Sama dengan kedua account |
| `note` | string | tidak | — |
| `occurred_at` | timestamptz | ya (`NOT NULL`) | Waktu kejadian menurut pengguna; `effective_at` kedua ledger entry (DEC-041). Aturan masa depan dan default sama dengan `transactions.occurred_at` (DEC-044) |
| `created_at` | timestamptz | ya | — |

Unique: `(id, user_id, currency_code)` dan `(id, user_id)` (target FK `reversals`). Composite FK: `(from_account_id, user_id, currency_code)` dan `(to_account_id, user_id, currency_code)` → `accounts`, `ON DELETE RESTRICT` (DEC-045).

### reversals

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `transaction_id` | uuid (FK → `transactions.id`) | salah satu | Unik |
| `transfer_id` | uuid (FK → `transfers.id`) | salah satu | Unik |
| `reason` | string | ya | Alasan pembatalan; CHECK `btrim(reason) <> ''` (DEC-046) |
| `created_at` | timestamptz | ya | Waktu reversal, selalu ditentukan server dari referensi waktu request; nilai yang sama menjadi `effective_at` ledger entry `REVERSAL` (DEC-025, DEC-044) |

Unique: `(id, user_id)`. Composite FK: `(transaction_id, user_id)` → `transactions`, `(transfer_id, user_id)` → `transfers`, `ON DELETE RESTRICT` (DEC-045).

Check constraint: tepat satu dari `transaction_id` dan `transfer_id` terisi. Satu tabel untuk pembatalan transaksi dan transfer; menjadi sumber seluruh ledger entry `REVERSAL` (DEC-043).

### ledger_entries

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `account_id` | uuid (FK → `accounts.id`) | ya | Rekening yang berubah saldonya |
| `entry_type` | enum `OPENING_BALANCE` \| `INCOME` \| `EXPENSE` \| `TRANSFER_OUT` \| `TRANSFER_IN` \| `REVERSAL` | ya | Jenis pergerakan saldo (DEC-026, DEC-043) |
| `source_type` | enum `ACCOUNT_OPENING` \| `TRANSACTION` \| `TRANSFER` \| `REVERSAL` | ya | Jenis entitas sumber yang direferensikan (DEC-026, DEC-043) |
| `direction` | enum `DEBIT` \| `CREDIT` | ya | `DEBIT` mengurangi, `CREDIT` menambah saldo. Opening balance selalu `CREDIT` |
| `amount` | numeric(19,4) | ya | > 0 |
| `currency_code` | currency_code | ya | Sama dengan account |
| `transaction_id` | uuid (FK → `transactions.id`) | salah satu | Sumber: transaksi |
| `transfer_id` | uuid (FK → `transfers.id`) | salah satu | Sumber: transfer |
| `reversal_id` | uuid (FK → `reversals.id`) | salah satu | Sumber: reversal |
| `effective_at` | timestamptz | ya | Waktu pergerakan saldo berlaku; dasar saldo historis (DEC-025). Transaksi = `transactions.occurred_at`; transfer = `transfers.occurred_at`; reversal = `reversals.created_at` (DEC-041); opening balance = `accounts.created_at` (DEC-026) |
| `created_at` | timestamptz | ya | Waktu pencatatan ke sistem |

Check constraint (DEC-043): kombinasi `entry_type`, `source_type`, `direction`, dan FK sumber harus salah satu dari: `OPENING_BALANCE`/`ACCOUNT_OPENING`/`CREDIT`/tanpa FK; `INCOME`/`TRANSACTION`/`CREDIT`/`transaction_id`; `EXPENSE`/`TRANSACTION`/`DEBIT`/`transaction_id`; `TRANSFER_OUT`/`TRANSFER`/`DEBIT`/`transfer_id`; `TRANSFER_IN`/`TRANSFER`/`CREDIT`/`transfer_id`; `REVERSAL`/`REVERSAL`/`DEBIT` atau `CREDIT`/`reversal_id`. FK sumber lain harus kosong. Composite FK (DEC-045), semuanya `ON DELETE RESTRICT`: `(account_id, user_id, currency_code)` → `accounts`; `(transaction_id, user_id, currency_code)` → `transactions`; `(transfer_id, user_id, currency_code)` → `transfers`; `(reversal_id, user_id)` → `reversals`. Unique (DEC-026, DEC-046): partial unique `(account_id) WHERE entry_type = 'OPENING_BALANCE'`; `transaction_id`; `(transfer_id, direction)`; `(reversal_id, direction)`. Index (DEC-046, DEC-029): `(account_id, effective_at, created_at, id)` untuk saldo historis dan daftar ledger. Append-only, ditegakkan trigger yang menolak `UPDATE` dan `DELETE` (DEC-046). Saldo historis boleh negatif; hanya `accounts.balance` yang dibatasi ≥ 0 (DEC-041).

### idempotency_keys (DEC-033)

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK, UUID v7 |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik key |
| `operation` | enum `CREATE_ACCOUNT` \| `CREATE_TRANSACTION` \| `CREATE_TRANSFER` | ya | Identitas operasi API (DEC-047) |
| `key` | string | ya | Nilai header `Idempotency-Key` dari klien |
| `request_hash` | string | ya | Hash payload yang dinormalisasi |
| `resource_id` | uuid | ya | ID resource hasil operasi; selalu terisi karena hanya respons sukses yang disimpan (DEC-047) |
| `response_status` | integer | ya | Status HTTP hasil pertama (`201`, DEC-047) |
| `response_body` | jsonb | ya | Body respons sukses pertama |
| `created_at` | timestamptz | ya | Waktu pencatatan |

Constraint: `UNIQUE (user_id, operation, key)`; CHECK `char_length(key) BETWEEN 1 AND 255` (DEC-046). Ditulis dalam database transaction yang sama dengan perubahan bisnisnya. Retensi permanen selama MVP. Menggantikan kolom `transfers.idempotency_key`.

### user_settings (Optional MVP)

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `user_id` | uuid (PK, FK → `users.id`) | ya | Satu baris per pengguna |
| `theme` | enum `LIGHT` \| `DARK` | ya | DEC-004 |
| `updated_at` | timestamptz | ya | DEC-046 |

Primary key memakai `user_id` (relasi 1 ke 0..1 dengan `users`), bukan UUID v7 baru, sehingga tidak memakai `uuidv7()`. Pengecualian ini dicatat sesuai aturan primary key (DEC-031).

Locale tidak termasuk Settings minimal MVP; tampilan memakai format Indonesia.

### budgets dan budget_items (Post-MVP)

Rancangan dari draft sebelumnya dipertahankan untuk referensi dan difinalkan saat Budgets dijadwalkan: `budgets(id, user_id, name, currency_code, period_start, period_end)` dan `budget_items(id, budget_id, category_id, limit_amount)` dengan `category_id` unik per budget.

### goals dan goal_accounts (Post-MVP, DEC-017)

| Tabel | Kolom | Keterangan |
|---|---|---|
| `goals` | `id`, `user_id`, `name`, `target_amount` (> 0), `currency_code`, `target_date`, `status` (aktif/nonaktif), `created_at` | Progres diturunkan dari saldo account tertaut; tidak ada `current_amount` |
| `goal_accounts` | `goal_id`, `account_id` | Account dan goal ber-currency sama; satu account hanya pada satu goal aktif (mekanisme constraint difinalkan saat Goals dijadwalkan) |

`goals.current_amount` dan `goal_contributions` DEPRECATED (DEC-017).

## Aturan data

- Nilai uang disimpan sebagai `NUMERIC(19,4)`, diolah sebagai `Prisma.Decimal`, dan dikirim di JSON sebagai string empat desimal (DEC-030). Input dengan lebih dari 4 desimal atau lebih dari 15 digit integer ditolak, bukan dibulatkan.
- Field sensitif (`password_hash`, `token_hash`) tidak pernah dikembalikan ke klien.
- Validasi enum, rentang nominal, currency, dan kepemilikan relasi dilakukan di server dan diperkuat database constraint.
