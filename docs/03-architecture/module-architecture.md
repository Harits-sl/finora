# FINORA — Module Architecture

## Tujuan dan ruang lingkup

Dokumen ini mendefinisikan daftar modul FINORA, kepemilikan data tiap modul, aturan dependensi antarmodul, serta canonical business calculations. Dokumen ini adalah rujukan utama untuk penamaan modul.

Dasar keputusan: DEC-001, DEC-007, DEC-008 pada `../07-decisions/architecture-decision-records.md`. Seluruh modul di bawah adalah modul backend NestJS di `apps/api`; `apps/web` memiliki area UI yang sejajar tetapi tidak memiliki business logic.

## Daftar modul

Tidak ada modul yang menjadi induk modul lain.

| Modul | Cakupan | Tanggung jawab | Entitas yang dimiliki |
|---|---|---|---|
| Authentication | Core MVP | Registrasi, verifikasi email, login, logout, session, password reset, change password, identitas pengguna | `users`, `sessions`, `auth_tokens` |
| Accounts | Core MVP | Pengelolaan rekening, opening balance, posting service (satu-satunya jalur ledger dan saldo), validasi saldo, locking, rekonsiliasi | `accounts`, `ledger_entries` (DEC-023) |
| Transactions | Core MVP | Transaksi income/expense, reversal, transfer dan transfer reversal, serta kategori | `transactions`, `transfers`, `reversals`, `categories`, `hidden_categories` (DEC-023) |
| Dashboard | Core MVP | Menyajikan ringkasan lintas domain | — (tidak memiliki entitas) |
| Reports | Optional MVP | Agregasi dan analisis keuangan | — (hanya membaca) |
| Settings | Optional MVP | Preferensi pengguna, termasuk tema | `user_settings` |
| Budgets | Post-MVP | Anggaran per periode dan kategori | `budgets`, `budget_items` |
| Goals | Post-MVP | Target keuangan dengan Linked Account Progress | `goals`, `goal_accounts` |
| AI Assistant | Post-MVP | Antarmuka bantuan berbasis AI | — |

Nama tabel mengikuti `../04-database/data-dictionary.md`.

### Catatan batas modul

- **Authentication adalah modul tersendiri**, bukan sub-bagian Settings.
- **Dashboard bukan modul induk.** Dashboard hanya mengonsumsi ringkasan.
- **Categories berada di dalam domain Transactions** untuk MVP. Transaksi income/expense wajib berkategori dengan tipe yang cocok; transfer dan opening balance tidak berkategori (DEC-040).
- **Transfers berada di dalam domain Transactions** (DEC-023), bukan modul tersendiri. Tidak ada Ledger module terpisah untuk MVP.
- **Perubahan saldo hanya melalui satu jalur: Accounts posting service** (DEC-023). Transaksi, reversal, transfer, dan opening balance menulis ledger entry dan memperbarui `accounts.balance` hanya lewat service ini, dalam database transaction yang sama dengan operasi pemanggilnya.
- **Reports dan Dashboard adalah dua modul berbeda** dan wajib memakai canonical business calculations yang sama.

## Aturan dependensi

- Dashboard dan Reports membaca melalui canonical calculation service, tidak melalui query langsung ke tabel milik modul lain.
- Arah dependensi satu arah: modul domain tidak mengetahui Dashboard/Reports.
- Modul tidak mengakses tabel milik modul lain secara langsung; gunakan service yang diekspor modul pemilik.
- Otorisasi dan isolasi data per pengguna diterapkan di backend (service layer dan database constraint bila memungkinkan), bukan di UI.
- Controller hanya menangani HTTP concerns; repository hanya menangani persistence.
- Arah dependensi Transactions → Accounts (DEC-023). Accounts tidak mengimpor Transactions.

```mermaid
flowchart TD
    Auth[Authentication]
    Acc[Accounts: rekening, ledger, posting service]
    Tx[Transactions: transaksi, reversal, transfer, kategori]
    Calc[Canonical Calculation Service]
    Dash[Dashboard]
    Rep[Reports]
    Set[Settings]

    Acc --> Auth
    Tx --> Auth
    Set --> Auth
    Tx --> Acc
    Calc --> Acc
    Calc --> Tx
    Dash --> Calc
    Rep --> Calc
```

Panah `A --> B` berarti "A bergantung pada B" (memanggil service yang diekspor B). Transactions → Accounts adalah arah dependensi yang ditetapkan DEC-023; Accounts tidak boleh bergantung pada Transactions. Budgets dan Goals (Post-MVP) kelak mengonsumsi Canonical Calculation Service yang sama.

## Accounts posting service (APPROVED, DEC-023)

Satu public service milik Accounts adalah satu-satunya jalur yang menulis `ledger_entries` dan mengubah `accounts.balance`.

| Aturan | Penjelasan |
|---|---|
| Database transaction | Dikendalikan modul pemanggil. Posting service menerima `Prisma.TransactionClient` dan tidak membuka nested transaction independen |
| Batch | Satu panggilan dapat memuat beberapa posting; transfer dan transfer reversal mengirim debit dan credit sebagai satu batch atomik |
| Locking | Rekening yang terlibat dikunci dalam urutan `id` yang konsisten untuk mengurangi risiko deadlock |
| Validasi | Ownership, rekening aktif (belum soft delete; rekening soft-deleted tidak menerima posting baru, DEC-032), kecocokan `currency_code`, dan saldo aktual tidak negatif (DEC-011, DEC-041) |
| Soft delete rekening | Dimiliki Accounts. Hanya bila `accounts.balance` = `0.0000`, dengan pemeriksaan yang aman terhadap posting bersamaan; selain itu ditolak dengan `ACCOUNT_BALANCE_NOT_ZERO` (DEC-032) |
| Penulisan | Menulis ledger entry beserta `entry_type`, `source_type`, FK sumber, dan `effective_at` sesuai tabel kombinasi DEC-043, lalu memperbarui `accounts.balance` |
| Kecocokan dengan sumber | Memvalidasi hal yang tidak dapat diperiksa CHECK constraint: `INCOME`/`EXPENSE` sesuai `transactions.type`; account, amount, dan currency sesuai entitas sumber; arah entry `REVERSAL` membalik entry asli (DEC-043) |
| Reversal | Pembatalan transaksi menghasilkan satu entry `REVERSAL`; pembatalan transfer menghasilkan dua entry `REVERSAL` dalam satu batch. Semua entry satu operasi merujuk `reversal_id` yang sama. Transactions membuat baris `reversals` lalu memanggil posting service (DEC-023, DEC-043) |
| Rekonsiliasi | Dimiliki Accounts; menghitung ulang saldo dari ledger, termasuk opening balance |

Modul lain dilarang menulis `accounts.balance` atau `ledger_entries` secara langsung, termasuk lewat Prisma client atau raw SQL. Interface: `AccountsPostingService.post(tx: Prisma.TransactionClient, request: PostingRequest)` dengan locking `SELECT ... FOR UPDATE` dalam urutan `id` (DEC-047; Amandemen APPROVED (26 Desember 2026): mode lock `FOR NO KEY UPDATE`, lihat IB-22).

## Canonical business calculations (single source of truth)

Dashboard dan Reports (serta Budgets dan Goals saat dirilis) **wajib** memakai definisi berikut. Jangan menulis ulang rumus ini di dokumen lain. Implementasinya berupa satu service bersama di `apps/api`.

Seluruh perhitungan dibatasi pada data milik pengguna aktif dan tidak pernah mencampur `currency_code` yang berbeda. Pada MVP seluruh data ber-currency IDR (DEC-013).

Aturan aritmetika (DEC-030): seluruh penjumlahan, pengurangan, dan perbandingan nominal memakai `Prisma.Decimal`, baik di service maupun saat membaca hasil agregat database. Nominal tidak pernah dikonversi ke JavaScript `number`. Hasil dikirim ke API sebagai string empat desimal.

Terdapat dua jenis perhitungan yang berbeda (DEC-025) dan tidak boleh dicampur:

1. **Aktivitas transaksi** — pemasukan, pengeluaran, dan net cashflow per periode. Berbasis tabel `transactions` dan `occurred_at`. Transaksi yang sudah di-reverse dikeluarkan dari periode aslinya; reversal tidak dihitung pada periode mana pun.
2. **Perubahan saldo** — saldo saat ini dan saldo historis. Berbasis `ledger_entries` dan `effective_at`. Transaksi asli dan reversal sama-sama tercatat pada waktu pergerakannya masing-masing. Saldo saat ini dibaca dari `accounts.balance`; saldo historis dijumlahkan dari ledger. Validasi saldo hanya memakai saldo saat ini (DEC-041).

Karena itu, untuk periode yang memuat reversal, net cashflow tidak harus sama dengan selisih saldo awal dan akhir periode.

| Besaran | Definisi | Status |
|---|---|---|
| Saldo account (canonical) | Jumlah seluruh ledger entries account, termasuk opening balance: credit − debit | APPROVED (DEC-011, DEC-026) |
| Saldo account historis per waktu T | Jumlah ledger entries account dengan `effective_at` ≤ T: credit − debit. Tidak menulis ulang histori: entry reversal efektif pada waktu reversal dibuat | APPROVED (DEC-025, DEC-041). `effective_at`: transaksi/transfer = `occurred_at`; reversal = waktu reversal dibuat. Boleh negatif akibat transaksi mundur |
| Saldo account (tampilan) | `accounts.balance` (stored balance), yang harus selalu sama dengan saldo canonical; tidak boleh negatif dan menjadi satu-satunya dasar validasi saldo | APPROVED (DEC-011, DEC-041) |
| Total saldo | Jumlah `accounts.balance` seluruh account aktif (belum soft delete) milik pengguna, per `currency_code` | APPROVED (DEC-032) |
| Total pemasukan periode | Jumlah `amount` transaksi `type = INCOME` dengan `occurred_at` dalam periode dan **tidak memiliki reversal** | Transfer tidak termasuk (DEC-010); reversal tidak dihitung pada periode mana pun (DEC-025); batas periode: tanggal lokal zona pengguna, rentang setengah terbuka (DEC-037) |
| Total pengeluaran periode | Jumlah `amount` transaksi `type = EXPENSE` dengan filter yang sama | Sama seperti di atas |
| Opening balance | Ledger entry `OPENING_BALANCE`. Masuk saldo canonical, saldo historis, dan rekonsiliasi; tidak masuk total pemasukan, total pengeluaran, net cashflow, maupun breakdown kategori | APPROVED (DEC-026) |
| Breakdown kategori | Total pemasukan/pengeluaran periode dikelompokkan menurut `category_id` saat ini | Kategori terbaru berlaku untuk periode lampau (DEC-024). Setiap income/expense pasti berkategori, sehingga tidak ada kelompok "tanpa kategori"; transfer dan opening balance tidak termasuk (DEC-040) |
| Arus kas bersih | Total pemasukan − total pengeluaran | Satu rumus untuk Dashboard dan Reports |
| Rekonsiliasi | Hitung ulang saldo canonical dari ledger, termasuk opening balance dan rekening yang sudah soft delete, dan bandingkan dengan `accounts.balance` | APPROVED (DEC-011, DEC-026); dimiliki Accounts (DEC-023) |
| Realisasi anggaran | Total pengeluaran pada kategori anggaran dalam periode anggaran | Post-MVP |
| Progres goal | Jumlah saldo account yang ditautkan ke goal, ber-currency sama dengan goal; satu account hanya pada satu goal aktif | APPROVED (DEC-017), Post-MVP |
