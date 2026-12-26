# FINORA — Database Design

## Tujuan dan ruang lingkup

Dokumen ini adalah rujukan **business rules integritas data** dan prinsip desain database FINORA. Nama field ada di `data-dictionary.md`; relasi digambarkan di `erd.md`. Dokumen ini **bukan** migration atau skema final. Katalog constraint dan index lengkap ada di `schema-constraint-catalog.md` (APPROVED, DEC-046).

Status: aturan bertanda APPROVED bersumber dari Project Final Rules dan ADR. Struktur tabel konkret sudah diimplementasikan di `apps/api/prisma/schema.prisma` dan migration `apps/api/prisma/migrations/20261225063029_init` (25 Desember 2026).

## Fondasi (APPROVED)

| Aspek | Keputusan | Rujukan |
|---|---|---|
| Database | Satu PostgreSQL 18 database (minimum 18, patch release terbaru), diakses hanya oleh `apps/api` melalui Prisma ORM 7 | DEC-007, DEC-031 |
| Primary key | UUID v7, tipe native `uuid`; foreign key bertipe sama. Dibuat hanya oleh database lewat `DEFAULT uuidv7()`; tidak ada generator atau fallback di aplikasi | DEC-019, DEC-031 |
| Nilai uang | `NUMERIC(19,4)` untuk semua kolom nominal; tanpa floating point; input > 4 desimal ditolak | DEC-030 |
| Currency | `currency_code` pada entitas finansial, default `IDR` | DEC-013 |
| Saldo | Hybrid Stored Balance + Ledger | DEC-011 |
| Tipe rekening | Enum `CASH`, `BANK`, `E_WALLET`, `OTHER`; semua tipe tunduk pada aturan saldo aktual tidak negatif; kartu kredit tidak didukung di MVP | DEC-038 |
| Pembatalan | Reversal; tidak ada penghapusan langsung data finansial | DEC-012 |
| Waktu | Semua timestamp disimpan sebagai PostgreSQL `TIMESTAMPTZ` (instant waktu); zona waktu tampilan dan batas periode memakai `users.timezone` (default `Asia/Jakarta`; WIB/WITA/WIT) | DEC-044, DEC-037 |

Penamaan kolom database memakai `snake_case`; field Prisma dan API memakai `camelCase` dengan `@map`/`@@map` ke nama database (APPROVED, DEC-028). Nilai enum ditulis UPPER_SNAKE_CASE, sama di database, Prisma, dan JSON API (APPROVED, DEC-042).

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
| `reversals` | Core MVP | Satu tabel untuk pembatalan transaksi maupun transfer (APPROVED, DEC-043) |
| `ledger_entries` | Core MVP | Source of truth pergerakan saldo |
| `idempotency_keys` | Core MVP | Idempotency untuk `POST /accounts`, `POST /transactions`, `POST /transfers` (DEC-033) |
| `user_settings` | Optional MVP | Theme preference |
| `budgets`, `budget_items` | Post-MVP | — |
| `goals`, `goal_accounts` | Post-MVP | Linked Account Progress |

## Ownership (APPROVED)

- Setiap account dan data finansial dimiliki satu user (DEC-022). User hanya dapat mengakses datanya.
- `user_id` diambil dari session terverifikasi, tidak pernah dipercaya dari request.
- Setiap foreign key ke entitas milik pengguna (`account_id`, `category_id`, `from_account_id`, `to_account_id`, `transaction_id`, `transfer_id`) wajib divalidasi kepemilikannya di service layer.
- Ownership dan currency ditegakkan database melalui composite foreign key (APPROVED, DEC-045). Composite unique pada tabel induk:

| Tabel | Unique constraint |
|---|---|
| `accounts` | `(id, user_id, currency_code)` |
| `transactions` | `(id, user_id, currency_code)` dan `(id, user_id)` |
| `transfers` | `(id, user_id, currency_code)` dan `(id, user_id)` |
| `reversals` | `(id, user_id)` |

- Composite foreign key:

| Tabel anak | Kolom | Ke |
|---|---|---|
| `transactions` | `(account_id, user_id, currency_code)` | `accounts (id, user_id, currency_code)` |
| `transfers` | `(from_account_id, user_id, currency_code)` | `accounts (id, user_id, currency_code)` |
| `transfers` | `(to_account_id, user_id, currency_code)` | `accounts (id, user_id, currency_code)` |
| `reversals` | `(transaction_id, user_id)` | `transactions (id, user_id)` |
| `reversals` | `(transfer_id, user_id)` | `transfers (id, user_id)` |
| `ledger_entries` | `(account_id, user_id, currency_code)` | `accounts (id, user_id, currency_code)` |
| `ledger_entries` | `(transaction_id, user_id, currency_code)` | `transactions (id, user_id, currency_code)` |
| `ledger_entries` | `(transfer_id, user_id, currency_code)` | `transfers (id, user_id, currency_code)` |
| `ledger_entries` | `(reversal_id, user_id)` | `reversals (id, user_id)` |

- Seluruh FK finansial memakai `ON DELETE RESTRICT`. `accounts.currency_code` tidak dapat diubah selama direferensikan.
- Kecocokan rekening ledger entry dengan rekening sumbernya (misalnya entry transaksi berada di `transactions.account_id`) tetap diperiksa posting service.
- Tidak memakai composite FK: `category_id` dan `hidden_categories` (system category tidak punya `user_id`), serta `idempotency_keys.resource_id` (tanpa FK). Ketiganya divalidasi service.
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
- Validasi saldo aman terhadap request bersamaan. Posting service mengunci rekening dengan `SELECT ... FOR UPDATE` (Amandemen APPROVED (26 Desember 2026): mode lock `FOR NO KEY UPDATE`, lihat IB-22), lalu memeriksa `deleted_at`, currency, dan saldo di bawah lock tersebut (APPROVED, DEC-047); pada transfer, kunci kedua rekening dalam urutan `id` yang konsisten untuk mengurangi risiko deadlock (APPROVED, DEC-023). Locking dilakukan oleh Accounts posting service.
- Rekonsiliasi menghitung ulang saldo dari ledger dan membandingkannya dengan `accounts.balance`. Pemeriksaan memakai invariant query ledger ↔ sumber yang juga dijalankan integration test (DEC-046).
- Ledger entries bersifat append-only: tidak di-update dan tidak dihapus. Ditegakkan trigger `BEFORE UPDATE OR DELETE` yang menolak perubahan (DEC-046).
- Setiap ledger entry memiliki `effective_at`, yaitu waktu pergerakan saldo tersebut berlaku. Saldo historis pada waktu T = jumlah entry dengan `effective_at` ≤ T (DEC-025). Penetapan (APPROVED, DEC-041): entry transaksi = `occurred_at` transaksi; kedua entry transfer = `occurred_at` transfer; entry reversal = waktu reversal dibuat.
- `occurred_at` tidak boleh melewati waktu server saat request diproses; transaksi backdated diizinkan. Validasi dilakukan di backend, bukan dengan CHECK berbasis `now()` (DEC-044).
- Tiga timestamp dibedakan (DEC-041): `occurred_at` = waktu kejadian menurut pengguna; `effective_at` = waktu efektif untuk saldo historis; `created_at` = waktu pencatatan ke sistem.
- Saldo saat ini (`accounts.balance`) dan saldo historis (jumlah ledger sampai T) adalah dua perhitungan berbeda.
- Ledger entry selalu ber-`currency_code` sama dengan account-nya.

## Jenis dan sumber ledger entry (APPROVED, DEC-043)

- `entry_type` = jenis pergerakan saldo; `source_type` = jenis entitas sumber yang direferensikan.
- Kombinasi yang diizinkan:

| `entry_type` | `source_type` | `direction` | FK wajib |
|---|---|---|---|
| `OPENING_BALANCE` | `ACCOUNT_OPENING` | `CREDIT` | Tidak ada |
| `INCOME` | `TRANSACTION` | `CREDIT` | `transaction_id` |
| `EXPENSE` | `TRANSACTION` | `DEBIT` | `transaction_id` |
| `TRANSFER_OUT` | `TRANSFER` | `DEBIT` | `transfer_id` |
| `TRANSFER_IN` | `TRANSFER` | `CREDIT` | `transfer_id` |
| `REVERSAL` | `REVERSAL` | `DEBIT` atau `CREDIT` | `reversal_id` |

- CHECK constraint pada `ledger_entries` menolak kombinasi di luar tabel, termasuk FK sumber yang tidak sesuai: tepat FK yang tercantum terisi, dan FK sumber lain kosong. Untuk `OPENING_BALANCE` ketiga FK sumber kosong.
- Hal yang tidak dapat diperiksa CHECK (kecocokan dengan `transactions.type`, account, amount, currency, dan arah pembalikan) divalidasi oleh Accounts posting service.

## Opening balance (APPROVED, DEC-026)

- Saat rekening dibuat dengan saldo awal > 0, sistem menulis satu ledger entry `entry_type = OPENING_BALANCE`, `source_type = ACCOUNT_OPENING`, `direction = CREDIT`, `amount` = saldo awal, `effective_at` = `accounts.created_at`. Saldo awal Rp0 tidak menghasilkan ledger entry.
- Pembuatan rekening, opening balance entry, dan inisialisasi `accounts.balance` dilakukan dalam satu database transaction.
- Constraint (APPROVED, DEC-046):
  - Partial unique index `(account_id) WHERE entry_type = 'OPENING_BALANCE'`: maksimal satu opening balance per rekening.
  - Check: entry `OPENING_BALANCE` wajib `source_type = ACCOUNT_OPENING`, `direction = CREDIT`, dan `transaction_id`, `transfer_id`, `reversal_id` kosong.
  - Composite foreign key `(account_id, user_id, currency_code)` → `accounts` memastikan entry terhubung dengan rekening pemiliknya dan ber-currency sama (DEC-045).
- Opening balance hanya dibuat oleh alur pembuatan rekening, tidak oleh endpoint transaksi. Ledger append-only, sehingga opening balance tidak dapat diedit atau dihapus; reversal juga tidak dapat mereferensikannya.
- Rekonsiliasi menyertakan opening balance. Laporan aktivitas transaksi tidak menyertakannya.
- Kesalahan saldo awal dikoreksi dengan transaksi income/expense biasa.

## Transfer (APPROVED, DEC-010)

- Satu baris `transfers` dengan ID unik menghasilkan dua ledger entries yang mereferensikan transfer tersebut: debit pada `from_account_id`, credit pada `to_account_id`.
- `from_account_id` ≠ `to_account_id`; keduanya milik user yang sama dan ber-currency sama.
- Transfer dan kedua ledger entries disimpan dalam satu database transaction; kegagalan satu langkah me-rollback seluruh operasi.
- Idempotency key wajib; disimpan di tabel umum `idempotency_keys`, bukan kolom `transfers` (DEC-033).
- Transfer tidak dihitung sebagai pemasukan maupun pengeluaran.

## Reversal (APPROVED, DEC-012)

- Transaksi dan transfer tidak dihapus langsung; pembatalan memakai reversal. Data asli tetap disimpan.
- Reversal mereferensikan transaksi atau transfer asli dan wajib menyimpan alasan.
- Satu transaksi atau transfer hanya dapat direversal satu kali, dijaga oleh **unique constraint** di database.
- Reversal transaksi menulis satu ledger entry berlawanan arah. Transfer reversal menulis dua ledger entries berlawanan arah secara atomik.
- Koreksi = reversal + transaksi pengganti.
- Satu tabel `reversals` (APPROVED, DEC-043) dengan `transaction_id` dan `transfer_id` (tepat satu terisi, dijaga check constraint), masing-masing unique. Reversal atas reversal tidak didukung.
- Ledger entry hasil pembatalan selalu `entry_type = REVERSAL`, `source_type = REVERSAL`, dan merujuk `reversal_id` yang sama dalam satu operasi (DEC-043).
- Arah entry mengikuti dampak pembalikan: pembatalan `INCOME` → `DEBIT`; pembatalan `EXPENSE` → `CREDIT`; pembatalan transfer → `CREDIT` pada rekening asal dan `DEBIT` pada rekening tujuan, dalam satu batch atomik.
- Edit langsung (APPROVED, DEC-024): hanya `note` dan `category_id`, hanya pada transaksi yang belum direversal. Edit memperbarui `updated_at` dan tidak menyentuh ledger entries maupun saldo. Audit trail edit tidak diwajibkan untuk MVP.
- Perlakuan reversal (APPROVED, DEC-025):
  - Laporan transaksi: transaksi yang sudah di-reverse dikeluarkan dari total periode aslinya, dan reversal tidak dihitung sebagai pemasukan/pengeluaran pada periode mana pun.
  - Saldo: entry asli dan entry reversal tetap di ledger; reversal mengubah saldo pada waktu reversal dibuat, dan saldo historis sebelum waktu itu tidak ditulis ulang.

## Idempotency (APPROVED, DEC-033)

- Tabel `idempotency_keys` dengan `UNIQUE (user_id, operation, key)` berlaku untuk pembuatan rekening, transaksi, dan transfer.
- Idempotency record dan perubahan bisnis ditulis dalam satu database transaction. Operasi yang rollback tidak meninggalkan record sukses.
- Key sama + payload sama → replay `response_status` dan `response_body` pertama. Key sama + `request_hash` berbeda → `409 IDEMPOTENCY_KEY_REUSED`.
- Dua request bersamaan dengan key sama: advisory lock transaction-level (`pg_advisory_xact_lock`) per kombinasi user, operation, dan key menyerialisasi request. Request berikutnya menunggu, lalu me-replay atau ditolak sesuai hash tanpa mengeksekusi operasi. Unique constraint tetap menjadi pengaman terakhir. Implementasi: `apps/api/src/common/idempotency/` (DEC-047 IB-16).
- Reversal tidak memakai idempotency key; unique constraint pada `reversals` mencegah pembatalan ganda.
- Retensi permanen selama MVP. Hanya respons sukses (`201`) yang disimpan; error tidak disimpan dan retry setelah error diproses ulang (DEC-047).

## Kategori pada transaksi (APPROVED, DEC-014, DEC-040)

- `transactions.category_id` `NOT NULL`. Tabel `transactions` hanya berisi income/expense, sehingga constraint ini tidak mengenai transfer maupun opening balance.
- `transfers` tidak memiliki kolom kategori. `ledger_entries` tidak memiliki kolom kategori, sehingga tidak ada `NOT NULL` kategori pada ledger.
- Tipe kategori harus sama dengan `transactions.type`. Ditegakkan composite foreign key `(category_id, type)` → `categories(id, type)` dengan unique `(id, type)` pada `categories`, sehingga database menolak ketidakcocokan tipe (APPROVED, DEC-046).
- Kategori sistem "Lainnya" tersedia satu untuk income dan satu untuk expense, dikenali lewat `categories.system_key` (`OTHER_INCOME`, `OTHER_EXPENSE`). Setiap system category memiliki `system_key` unik; seed melakukan upsert berdasarkan `system_key` dan dijalankan di semua environment, termasuk produksi (DEC-046).
- "Lainnya" tidak dapat dihapus (berlaku untuk semua system category) dan tidak dapat disembunyikan. Penolakan hide ditegakkan di service dan diuji integration test, tanpa trigger database (DEC-046).
- Kategori tersembunyi atau soft-deleted ditolak untuk transaksi baru dan untuk edit kategori (DEC-024), tetapi transaksi lama tetap mereferensikannya.
- Ownership kategori: system category (`user_id` kosong) atau milik pengguna yang sama. Composite FK `(category_id, user_id)` tidak dapat dipakai untuk system category, sehingga ownership kategori divalidasi di service.
- Nama kategori (DEC-046): unik tanpa membedakan huruf besar-kecil per pengguna per `type` di antara kategori yang belum dihapus (partial unique), dan antar system category per `type`. Nama kategori pengguna yang sama dengan system category bertipe sama ditolak service dengan `CATEGORY_NAME_TAKEN`.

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
- Rekening soft-deleted tidak menerima posting ledger baru, termasuk transfer masuk, reversal, dan transfer reversal. Pelanggaran dikembalikan sebagai `ACCOUNT_NOT_ACTIVE` (DEC-046).
- CHECK `deleted_at IS NULL OR balance = 0` membuat database menolak rekening soft-deleted dengan saldo selain nol (DEC-046).
- Aman terhadap concurrency (IMPLEMENTED, tahap 3.2, selaras IB-22): soft delete mengunci baris rekening (`SELECT ... FOR NO KEY UPDATE`), memeriksa `balance = 0` dan `deleted_at IS NULL` di bawah lock itu, lalu mengisi `deleted_at`; posting service memeriksa `deleted_at IS NULL` pada baris yang sudah dikunci dengan mode yang sama. Keduanya bertemu di row lock yang sama. Pola atomic conditional update yang sebelumnya diusulkan tidak dipakai, sesuai IB-22.
- Saldo dikosongkan hanya lewat transaksi finansial normal (expense atau transfer), bukan dengan mengubah `accounts.balance` langsung.

## Authentication data (APPROVED, DEC-009)

- Password disimpan sebagai hash Argon2id.
- Email dinormalisasi (`trim` + huruf kecil) oleh backend sebelum disimpan dan dicari; database menjaga unique dan CHECK bentuk ternormalisasi (DEC-046).
- Session token dan auth token disimpan sebagai hash, bukan nilai mentah.
- Session memiliki idle expiry (7 hari, diperpanjang oleh aktivitas) dan absolute expiry (30 hari sejak dibuat); idle expiry tidak boleh melewati absolute expiry.
- Password reset mencabut seluruh session aktif pengguna dalam transaksi yang sama dengan penggantian password.

## Keamanan

- Semua query data pengguna dibatasi oleh identitas pengguna yang terautentikasi.
- Batasi hak akses kredensial database per environment dan lindungi backup.
- Jangan mencatat detail finansial atau kredensial ke log.
- Rencana backup, pemulihan, dan retensi data harus ada sebelum rilis produksi.
