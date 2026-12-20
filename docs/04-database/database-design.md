# FINORA — Database Design

## Tujuan dan ruang lingkup

Dokumen ini adalah rujukan **business rules integritas data** dan prinsip desain database FINORA. Nama field ada di `data-dictionary.md`; relasi digambarkan di `erd.md`. Dokumen ini **bukan** migration atau skema final.

Status: aturan bertanda APPROVED bersumber dari Project Final Rules dan ADR. Struktur tabel konkret berstatus PROPOSED sampai difinalisasi bersama Prisma schema.

## Fondasi (APPROVED)

| Aspek | Keputusan | Rujukan |
|---|---|---|
| Database | Satu PostgreSQL 18 database (minimum 18, patch release terbaru), diakses hanya oleh `apps/api` melalui Prisma ORM 7 | DEC-007, DEC-031 |
| Primary key | UUID v7, tipe native `uuid`; foreign key bertipe sama. Dibuat hanya oleh database lewat `DEFAULT uuidv7()`; tidak ada generator atau fallback di aplikasi | DEC-019, DEC-031 |
| Nilai uang | `NUMERIC(19,4)` untuk semua kolom nominal; tanpa floating point; input > 4 desimal ditolak | DEC-030 |
| Currency | `currency_code` pada entitas finansial, default `IDR` | DEC-013 |
| Saldo | Hybrid Stored Balance + Ledger | DEC-011 |
| Pembatalan | Reversal; tidak ada penghapusan langsung data finansial | DEC-012 |
| Waktu | Disimpan dengan zona waktu eksplisit (UTC); batas periode tampilan mengikuti DEC-037 | — |

Penamaan kolom database memakai `snake_case`; mapping ke nama field API mengikuti DEC-028.

## Entitas

| Tabel | Cakupan | Keterangan |
|---|---|---|
| `users` | Core MVP | Identitas dan kredensial |
| `sessions` | Core MVP | Satu baris per session perangkat |
| `auth_tokens` | Core MVP | Token verifikasi email dan password reset (disimpan sebagai hash) |
| `accounts` | Core MVP | Rekening dan stored balance |
| `categories` | Core MVP | System categories dan user-created categories |
| `hidden_categories` | Core MVP | System categories yang disembunyikan per pengguna |
| `transactions` | Core MVP | Transaksi income/expense |
| `transfers` | Core MVP | Transfer antar rekening |
| `reversals` | Core MVP | Pembatalan transaksi atau transfer (PROPOSED: tabel tersendiri) |
| `ledger_entries` | Core MVP | Source of truth pergerakan saldo |
| `user_settings` | Optional MVP | Theme preference |
| `budgets`, `budget_items` | Post-MVP | — |
| `goals`, `goal_accounts` | Post-MVP | Linked Account Progress |

## Ownership (APPROVED)

- Setiap account dan data finansial dimiliki satu user (DEC-022). User hanya dapat mengakses datanya.
- `user_id` diambil dari session terverifikasi, tidak pernah dipercaya dari request.
- Setiap foreign key ke entitas milik pengguna (`account_id`, `category_id`, `from_account_id`, `to_account_id`, `transaction_id`, `transfer_id`) wajib divalidasi kepemilikannya di service layer.
- Ownership juga ditegakkan oleh database constraint bila memungkinkan. **PROPOSED:** composite foreign key, misalnya `(account_id, user_id)` → `accounts(id, user_id)` dengan unique `(id, user_id)` pada tabel induk, sehingga database menolak relasi lintas pengguna.
- Category boleh berupa system category (`user_id` kosong) atau milik pengguna yang sama.

## Kepemilikan tabel dan jalur penulisan (APPROVED, DEC-023)

| Modul | Tabel |
|---|---|
| Accounts | `accounts`, `ledger_entries` |
| Transactions | `transactions`, `transfers`, `reversals`, `categories`, `hidden_categories` |

- `ledger_entries` dan `accounts.balance` hanya ditulis oleh Accounts posting service. Modul lain, seed, maupun raw SQL aplikasi tidak menulisnya secara langsung.
- Database transaction dikendalikan modul pemanggil; posting service menerima `Prisma.TransactionClient` dan tidak membuka nested transaction independen.
- Transactions menulis `transactions`, `transfers`, dan `reversals`, lalu memanggil posting service di database transaction yang sama.

## Balance dan ledger (APPROVED, DEC-011)

- `ledger_entries` adalah source of truth. `accounts.balance` adalah stored balance untuk pembacaan cepat.
- Setiap operasi finansial menulis ledger entry dan memperbarui `accounts.balance` di dalam **satu database transaction**.
- Saldo aktual saat ini tidak boleh negatif: dijaga oleh check constraint `accounts.balance >= 0` dan validasi di service. Saldo historis boleh negatif akibat pencatatan transaksi mundur (DEC-041).
- Pengeluaran, transfer, dan setiap operasi lain yang mendebit rekening ditolak bila saldo tidak mencukupi. Karena aturan saldo tidak negatif berlaku mutlak, reversal pemasukan yang membuat saldo negatif juga ditolak.
- Validasi saldo memakai saldo aktual (`accounts.balance` di bawah lock atau atomic update), tidak bergantung pada urutan `effective_at` (DEC-041).
- Validasi saldo aman terhadap request bersamaan. **PROPOSED:** atomic conditional update (`UPDATE accounts SET balance = balance - :amount WHERE id = :id AND balance >= :amount`, gagal bila 0 baris) atau `SELECT ... FOR UPDATE`; pada transfer, kunci kedua rekening dalam urutan `id` yang konsisten untuk mengurangi risiko deadlock (APPROVED, DEC-023). Locking dilakukan oleh Accounts posting service.
- Rekonsiliasi menghitung ulang saldo dari ledger dan membandingkannya dengan `accounts.balance`.
- Ledger entries bersifat append-only: tidak di-update dan tidak dihapus.
- Setiap ledger entry memiliki `effective_at`, yaitu waktu pergerakan saldo tersebut berlaku. Saldo historis pada waktu T = jumlah entry dengan `effective_at` ≤ T (DEC-025). Penetapan (APPROVED, DEC-041): entry transaksi = `occurred_at` transaksi; kedua entry transfer = `occurred_at` transfer; entry reversal = waktu reversal dibuat.
- Tiga timestamp dibedakan (DEC-041): `occurred_at` = waktu kejadian menurut pengguna; `effective_at` = waktu efektif untuk saldo historis; `created_at` = waktu pencatatan ke sistem.
- Saldo saat ini (`accounts.balance`) dan saldo historis (jumlah ledger sampai T) adalah dua perhitungan berbeda.
- Ledger entry selalu ber-`currency_code` sama dengan account-nya.

## Opening balance (APPROVED, DEC-026)

- Saat rekening dibuat dengan saldo awal > 0, sistem menulis satu ledger entry `entry_type = OPENING_BALANCE`, `source_type = ACCOUNT_OPENING`, direction credit, `amount` = saldo awal, `effective_at` = `accounts.created_at`. Saldo awal Rp0 tidak menghasilkan ledger entry.
- Pembuatan rekening, opening balance entry, dan inisialisasi `accounts.balance` dilakukan dalam satu database transaction.
- Constraint (PROPOSED):
  - Partial unique index `(account_id) WHERE entry_type = 'OPENING_BALANCE'`: maksimal satu opening balance per rekening.
  - Check: entry `OPENING_BALANCE` wajib `source_type = ACCOUNT_OPENING`, direction credit, dan `transaction_id`, `transfer_id`, `reversal_id` kosong.
  - Composite foreign key `(account_id, user_id)` → `accounts(id, user_id)` memastikan entry terhubung dengan rekening pemiliknya.
- Opening balance hanya dibuat oleh alur pembuatan rekening, tidak oleh endpoint transaksi. Ledger append-only, sehingga opening balance tidak dapat diedit atau dihapus; reversal juga tidak dapat mereferensikannya.
- Rekonsiliasi menyertakan opening balance. Laporan aktivitas transaksi tidak menyertakannya.
- Kesalahan saldo awal dikoreksi dengan transaksi income/expense biasa.

## Transfer (APPROVED, DEC-010)

- Satu baris `transfers` dengan ID unik menghasilkan dua ledger entries yang mereferensikan transfer tersebut: debit pada `from_account_id`, credit pada `to_account_id`.
- `from_account_id` ≠ `to_account_id`; keduanya milik user yang sama dan ber-currency sama.
- Transfer dan kedua ledger entries disimpan dalam satu database transaction; kegagalan satu langkah me-rollback seluruh operasi.
- Idempotency key wajib dan unik per pengguna; retry dengan key yang sama tidak membuat transfer baru. Perilaku bila key sama dipakai dengan payload berbeda ditetapkan di API contract.
- Transfer tidak dihitung sebagai pemasukan maupun pengeluaran.

## Reversal (APPROVED, DEC-012)

- Transaksi dan transfer tidak dihapus langsung; pembatalan memakai reversal. Data asli tetap disimpan.
- Reversal mereferensikan transaksi atau transfer asli dan wajib menyimpan alasan.
- Satu transaksi atau transfer hanya dapat direversal satu kali, dijaga oleh **unique constraint** di database.
- Reversal transaksi menulis satu ledger entry berlawanan arah. Transfer reversal menulis dua ledger entries berlawanan arah secara atomik.
- Koreksi = reversal + transaksi pengganti.
- **PROPOSED:** tabel `reversals` tersendiri dengan `transaction_id` dan `transfer_id` (tepat satu terisi, dijaga check constraint), masing-masing unique. Reversal atas reversal tidak didukung.
- Edit langsung (APPROVED, DEC-024): hanya `note` dan `category_id`, hanya pada transaksi yang belum direversal. Edit memperbarui `updated_at` dan tidak menyentuh ledger entries maupun saldo. Audit trail edit tidak diwajibkan untuk MVP.
- Perlakuan reversal (APPROVED, DEC-025):
  - Laporan transaksi: transaksi yang sudah di-reverse dikeluarkan dari total periode aslinya, dan reversal tidak dihitung sebagai pemasukan/pengeluaran pada periode mana pun.
  - Saldo: entry asli dan entry reversal tetap di ledger; reversal mengubah saldo pada waktu reversal dibuat, dan saldo historis sebelum waktu itu tidak ditulis ulang.

## Kategori pada transaksi (APPROVED, DEC-014, DEC-040)

- `transactions.category_id` `NOT NULL`. Tabel `transactions` hanya berisi income/expense, sehingga constraint ini tidak mengenai transfer maupun opening balance.
- `transfers` tidak memiliki kolom kategori. `ledger_entries` tidak memiliki kolom kategori, sehingga tidak ada `NOT NULL` kategori pada ledger.
- Tipe kategori harus sama dengan `transactions.type`. **PROPOSED:** composite foreign key `(category_id, type)` → `categories(id, type)` dengan unique `(id, type)` pada `categories`, sehingga database menolak ketidakcocokan tipe.
- Kategori sistem "Lainnya" tersedia satu untuk income dan satu untuk expense, dikenali lewat `categories.system_key` (PROPOSED: `OTHER_INCOME`, `OTHER_EXPENSE`; unique). Keduanya dibuat oleh seed.
- "Lainnya" tidak dapat dihapus (berlaku untuk semua system category) dan tidak dapat disembunyikan. Penolakan hide ditegakkan di service; penegakan di database (misalnya trigger pada `hidden_categories`) diputuskan saat finalisasi schema.
- Kategori tersembunyi atau soft-deleted ditolak untuk transaksi baru dan untuk edit kategori (DEC-024), tetapi transaksi lama tetap mereferensikannya.
- Ownership kategori: system category (`user_id` kosong) atau milik pengguna yang sama. Composite FK `(category_id, user_id)` tidak dapat dipakai untuk system category, sehingga ownership kategori divalidasi di service.

## Deletion (APPROVED, DEC-012)

| Data | Perlakuan |
|---|---|
| `accounts` | Soft delete (`deleted_at`), hanya bila `balance` = `0.0000`; selain itu ditolak dengan `ACCOUNT_BALANCE_NOT_ZERO` (DEC-032) |
| User-created `categories` | Soft delete (`deleted_at`) |
| System `categories` | Tidak dihapus; dapat disembunyikan per pengguna melalui `hidden_categories`, kecuali "Lainnya" (DEC-040) |
| `transactions`, `transfers`, `reversals`, `ledger_entries` | Tidak pernah dihapus langsung |
| `sessions`, `auth_tokens` yang kedaluwarsa | Boleh hard delete |

Category atau account yang sudah dipakai transaksi tetap dapat direferensikan setelah soft delete (referential integrity terjaga), tetapi tidak tersedia untuk transaksi baru.

Soft delete rekening (APPROVED, DEC-032):
- Saldo diperiksa dari `accounts.balance`. Soft delete tidak menghapus ledger entries, dan ledger rekening tersebut tetap ikut rekonsiliasi.
- Rekening soft-deleted tidak menerima posting ledger baru, termasuk transfer masuk, reversal, dan transfer reversal.
- Aman terhadap concurrency (PROPOSED): soft delete memakai atomic conditional update `UPDATE accounts SET deleted_at = now() WHERE id = :id AND user_id = :userId AND deleted_at IS NULL AND balance = 0`; posting service memeriksa `deleted_at IS NULL` pada baris rekening yang sudah dikunci. Keduanya bertemu di row lock yang sama.
- Saldo dikosongkan hanya lewat transaksi finansial normal (expense atau transfer), bukan dengan mengubah `accounts.balance` langsung.

## Authentication data (APPROVED, DEC-009)

- Password disimpan sebagai hash Argon2id.
- Session token dan auth token disimpan sebagai hash, bukan nilai mentah.
- Session memiliki idle expiry (7 hari, diperpanjang oleh aktivitas) dan absolute expiry (30 hari sejak dibuat); idle expiry tidak boleh melewati absolute expiry.
- Password reset mencabut seluruh session aktif pengguna dalam transaksi yang sama dengan penggantian password.

## Keamanan

- Semua query data pengguna dibatasi oleh identitas pengguna yang terautentikasi.
- Batasi hak akses kredensial database per environment dan lindungi backup.
- Jangan mencatat detail finansial atau kredensial ke log.
- Rencana backup, pemulihan, dan retensi data harus ada sebelum rilis produksi.
