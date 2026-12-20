# FINORA — Database Design

## Tujuan dan ruang lingkup

Dokumen ini adalah rujukan **business rules integritas data** dan prinsip desain database FINORA. Nama field ada di `data-dictionary.md`; relasi digambarkan di `erd.md`. Dokumen ini **bukan** migration atau skema final.

Status: aturan bertanda APPROVED bersumber dari Project Final Rules dan ADR. Struktur tabel konkret berstatus PROPOSED sampai difinalisasi bersama Prisma schema.

## Fondasi (APPROVED)

| Aspek | Keputusan | Rujukan |
|---|---|---|
| Database | Satu PostgreSQL database, diakses hanya oleh `apps/api` melalui Prisma ORM 7 | DEC-007 |
| Primary key | UUID v7, tipe native `uuid`; foreign key bertipe sama | DEC-019; generation OPEN (DEC-031) |
| Nilai uang | Tipe numerik presisi tetap, bukan floating point | Tipe dan skala OPEN (DEC-030) |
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

## Balance dan ledger (APPROVED, DEC-011)

- `ledger_entries` adalah source of truth. `accounts.balance` adalah stored balance untuk pembacaan cepat.
- Setiap operasi finansial menulis ledger entry dan memperbarui `accounts.balance` di dalam **satu database transaction**.
- Saldo tidak boleh negatif: dijaga oleh check constraint `accounts.balance >= 0` dan validasi di service.
- Pengeluaran, transfer, dan setiap operasi lain yang mendebit rekening ditolak bila saldo tidak mencukupi. Karena aturan saldo tidak negatif berlaku mutlak, reversal pemasukan yang membuat saldo negatif juga ditolak.
- Validasi saldo aman terhadap request bersamaan. **PROPOSED:** atomic conditional update (`UPDATE accounts SET balance = balance - :amount WHERE id = :id AND balance >= :amount`, gagal bila 0 baris) atau `SELECT ... FOR UPDATE`; pada transfer, kunci kedua rekening dalam urutan `id` yang konsisten untuk mencegah deadlock.
- Rekonsiliasi menghitung ulang saldo dari ledger dan membandingkannya dengan `accounts.balance`.
- Ledger entries bersifat append-only: tidak di-update dan tidak dihapus.
- Ledger entry selalu ber-`currency_code` sama dengan account-nya.
- Representasi opening balance: OPEN (DEC-026).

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
- Field yang boleh diedit tanpa reversal: OPEN (DEC-024). Perlakuan reversal pada total periode: OPEN (DEC-025).

## Deletion (APPROVED, DEC-012)

| Data | Perlakuan |
|---|---|
| `accounts` | Soft delete (`deleted_at`); aturan untuk saldo bukan nol OPEN (DEC-032) |
| User-created `categories` | Soft delete (`deleted_at`) |
| System `categories` | Tidak dihapus; dapat disembunyikan per pengguna melalui `hidden_categories` |
| `transactions`, `transfers`, `reversals`, `ledger_entries` | Tidak pernah dihapus langsung |
| `sessions`, `auth_tokens` yang kedaluwarsa | Boleh hard delete |

Category atau account yang sudah dipakai transaksi tetap dapat direferensikan setelah soft delete (referential integrity terjaga), tetapi tidak tersedia untuk transaksi baru.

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
