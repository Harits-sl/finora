# FINORA — Data Dictionary (Draft)

## Tujuan dan ruang lingkup

Dokumen ini adalah rujukan **nama kolom database** dan semantiknya. Nama di sini dipakai apa adanya oleh `erd.md`. Nama field pada API mengikuti mapping DEC-028. Business rules ada di `database-design.md`.

Status: **draft (PROPOSED)**. Konsep yang diwajibkan Project Final Rules (ledger, transfer, reversal, session, soft delete, `currency_code`, UUID v7) sudah APPROVED; kolom konkret difinalkan bersama Prisma schema.

Konvensi tipe:
- `uuid`: UUID v7, tipe native PostgreSQL (DEC-019).
- `money`: tipe numerik presisi tetap; tipe dan skala OPEN (DEC-030). Bukan tipe `money` PostgreSQL.
- `timestamptz`: timestamp dengan zona waktu.
- `currency_code`: kode ISO 4217 tiga huruf, default `IDR` (DEC-013).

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
| Transfer | `transfers` | DEC-023 | Core |
| Reversal | `reversals` | DEC-023 | Core |
| LedgerEntry | `ledger_entries` | DEC-023 | Core |
| UserSetting | `user_settings` | Settings | Optional |
| Budget, BudgetItem | `budgets`, `budget_items` | Budgets | Post-MVP |
| Goal, GoalAccount | `goals`, `goal_accounts` | Goals | Post-MVP |

## Detail kolom

### users

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `email` | string | ya | Unik tanpa membedakan huruf besar/kecil |
| `display_name` | string | ya | Nama tampilan |
| `password_hash` | string | ya | Argon2id; tidak pernah dikembalikan ke klien |
| `email_verified_at` | timestamptz | tidak | Kosong bila belum terverifikasi (DEC-035) |
| `created_at` | timestamptz | ya | — |
| `updated_at` | timestamptz | ya | — |

### sessions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK; dipakai untuk mencabut session tertentu |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `token_hash` | string | ya | Unik; hash token cookie |
| `user_agent` | string | tidak | Untuk menampilkan perangkat (PROPOSED) |
| `created_at` | timestamptz | ya | — |
| `last_activity_at` | timestamptz | ya | Diperbarui oleh aktivitas |
| `idle_expires_at` | timestamptz | ya | `last_activity_at` + 7 hari, maksimal `absolute_expires_at` |
| `absolute_expires_at` | timestamptz | ya | `created_at` + 30 hari |
| `revoked_at` | timestamptz | tidak | Diisi saat logout atau pencabutan; baris boleh di-hard delete |

### auth_tokens

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | — |
| `purpose` | enum `email_verification` \| `password_reset` | ya | — |
| `token_hash` | string | ya | Unik |
| `expires_at` | timestamptz | ya | Durasi berlaku ditetapkan di Implementation Blueprint |
| `used_at` | timestamptz | tidak | Token sekali pakai |
| `created_at` | timestamptz | ya | — |

### accounts

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `name` | string | ya | Nama rekening |
| `type` | enum | ya | Daftar nilai OPEN (DEC-038) |
| `currency_code` | currency_code | ya | Default `IDR`; tidak dapat diubah setelah ada ledger entry (PROPOSED) |
| `balance` | money | ya | Stored balance; check `>= 0`; hanya berubah bersama ledger entry |
| `created_at` | timestamptz | ya | — |
| `updated_at` | timestamptz | ya | — |
| `deleted_at` | timestamptz | tidak | Soft delete |

Opening balance: representasinya OPEN (DEC-026).

### categories

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | tidak | Kosong = system category; terisi = user-created category |
| `name` | string | ya | Unik per pengguna per `type` di antara kategori yang belum dihapus (PROPOSED) |
| `type` | enum `income` \| `expense` | ya | Harus cocok dengan `transactions.type` |
| `icon` | string | tidak | Pengenal ikon |
| `created_at` | timestamptz | ya | — |
| `deleted_at` | timestamptz | tidak | Soft delete; hanya untuk user-created category (check: system category selalu kosong) |

### hidden_categories

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `user_id` | uuid (FK → `users.id`) | ya | PK bagian 1 |
| `category_id` | uuid (FK → `categories.id`) | ya | PK bagian 2; hanya system category |
| `created_at` | timestamptz | ya | — |

Tabel penghubung memakai composite PK, bukan UUID v7, karena tidak memiliki identitas sendiri. Pengecualian ini dicatat sesuai aturan primary key.

### transactions

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `account_id` | uuid (FK → `accounts.id`) | ya | Milik user yang sama |
| `category_id` | uuid (FK → `categories.id`) | DEC-040 | Tersedia untuk pengguna; tipe cocok |
| `type` | enum `income` \| `expense` | ya | Dasar agregasi pemasukan/pengeluaran |
| `amount` | money | ya | Selalu > 0; arah ditentukan `type` |
| `currency_code` | currency_code | ya | Sama dengan `accounts.currency_code` |
| `note` | string | tidak | Catatan bebas |
| `occurred_at` | timestamptz | ya | Waktu kejadian; dasar periode laporan |
| `created_at` | timestamptz | ya | Waktu pencatatan |

Tidak ada `deleted_at`: transaksi tidak dihapus (DEC-012).

### transfers

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `from_account_id` | uuid (FK → `accounts.id`) | ya | Didebit |
| `to_account_id` | uuid (FK → `accounts.id`) | ya | Dikredit; check ≠ `from_account_id` |
| `amount` | money | ya | > 0 |
| `currency_code` | currency_code | ya | Sama dengan kedua account |
| `note` | string | tidak | — |
| `occurred_at` | timestamptz | ya | — |
| `idempotency_key` | string | ya | Unik per `user_id` |
| `created_at` | timestamptz | ya | — |

### reversals (PROPOSED)

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `transaction_id` | uuid (FK → `transactions.id`) | salah satu | Unik |
| `transfer_id` | uuid (FK → `transfers.id`) | salah satu | Unik |
| `reason` | string | ya | Alasan pembatalan, tidak boleh kosong |
| `created_at` | timestamptz | ya | Waktu reversal |

Check constraint: tepat satu dari `transaction_id` dan `transfer_id` terisi.

### ledger_entries

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | uuid | ya | PK |
| `user_id` | uuid (FK → `users.id`) | ya | Pemilik |
| `account_id` | uuid (FK → `accounts.id`) | ya | Rekening yang berubah saldonya |
| `direction` | enum `debit` \| `credit` | ya | Debit mengurangi, credit menambah saldo |
| `amount` | money | ya | > 0 |
| `currency_code` | currency_code | ya | Sama dengan account |
| `transaction_id` | uuid (FK → `transactions.id`) | salah satu | Sumber: transaksi |
| `transfer_id` | uuid (FK → `transfers.id`) | salah satu | Sumber: transfer |
| `reversal_id` | uuid (FK → `reversals.id`) | salah satu | Sumber: reversal |
| `created_at` | timestamptz | ya | — |

Check constraint: tepat satu sumber terisi (atau sumber opening balance, bergantung DEC-026). Unique (PROPOSED): `transaction_id`; `(transfer_id, direction)`; `(reversal_id, direction)`. Append-only.

### user_settings (Optional MVP)

| Kolom | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `user_id` | uuid (PK, FK → `users.id`) | ya | Satu baris per pengguna |
| `theme` | enum `light` \| `dark` | ya | DEC-004 |
| `timezone` | string | — | Bergantung DEC-037 |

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

- Nilai uang memakai tipe presisi tetap; representasi di JSON (rekomendasi: string desimal) mengikuti DEC-030.
- Field sensitif (`password_hash`, `token_hash`) tidak pernah dikembalikan ke klien.
- Validasi enum, rentang nominal, currency, dan kepemilikan relasi dilakukan di server dan diperkuat database constraint.
