# FINORA — Module Architecture

## Tujuan dan ruang lingkup

Dokumen ini mendefinisikan daftar modul FINORA, kepemilikan data tiap modul, aturan dependensi antarmodul, serta canonical business calculations. Dokumen ini adalah rujukan utama untuk penamaan modul.

Dasar keputusan: DEC-001, DEC-007, DEC-008 pada `../07-decisions/architecture-decision-records.md`. Seluruh modul di bawah adalah modul backend NestJS di `apps/api`; `apps/web` memiliki area UI yang sejajar tetapi tidak memiliki business logic.

## Daftar modul

Tidak ada modul yang menjadi induk modul lain.

| Modul | Cakupan | Tanggung jawab | Entitas yang dimiliki |
|---|---|---|---|
| Authentication | Core MVP | Registrasi, verifikasi email, login, logout, session, password reset, change password, identitas pengguna | `users`, `sessions`, `auth_tokens` |
| Accounts | Core MVP | Pengelolaan rekening dan stored balance | `accounts` (kepemilikan `ledger_entries` mengikuti DEC-023) |
| Transactions | Core MVP | Transaksi income/expense, reversal, dan kategori | `transactions`, `categories`, `hidden_categories` |
| Transfers | Core MVP | Transfer antar rekening dan transfer reversal | `transfers` (penempatan modul mengikuti DEC-023) |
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
- **Categories berada di dalam domain Transactions** untuk MVP.
- **Perubahan saldo hanya melalui satu jalur.** Setiap pembuatan transaksi, reversal, dan transfer menulis ledger entry dan memperbarui `accounts.balance` dalam database transaction yang sama. Modul pemilik jalur ini ditetapkan di DEC-023.
- **Reports dan Dashboard adalah dua modul berbeda** dan wajib memakai canonical business calculations yang sama.

## Aturan dependensi

- Dashboard dan Reports membaca melalui canonical calculation service, tidak melalui query langsung ke tabel milik modul lain.
- Arah dependensi satu arah: modul domain tidak mengetahui Dashboard/Reports.
- Modul tidak mengakses tabel milik modul lain secara langsung; gunakan service yang diekspor modul pemilik.
- Otorisasi dan isolasi data per pengguna diterapkan di backend (service layer dan database constraint bila memungkinkan), bukan di UI.
- Controller hanya menangani HTTP concerns; repository hanya menangani persistence.

```mermaid
flowchart TD
    Auth[Authentication]
    Acc[Accounts dan Ledger]
    Tx[Transactions dan Categories]
    Trf[Transfers]
    Calc[Canonical Calculation Service]
    Dash[Dashboard]
    Rep[Reports]
    Set[Settings]

    Auth --> Acc
    Auth --> Tx
    Auth --> Trf
    Auth --> Set
    Tx --> Acc
    Trf --> Acc
    Acc --> Calc
    Tx --> Calc
    Calc --> Dash
    Calc --> Rep
```

Panah berarti "menjadi prasyarat/penyedia data bagi". Budgets dan Goals (Post-MVP) kelak mengonsumsi Canonical Calculation Service yang sama.

## Canonical business calculations (single source of truth)

Dashboard dan Reports (serta Budgets dan Goals saat dirilis) **wajib** memakai definisi berikut. Jangan menulis ulang rumus ini di dokumen lain. Implementasinya berupa satu service bersama di `apps/api`.

Seluruh perhitungan dibatasi pada data milik pengguna aktif dan tidak pernah mencampur `currency_code` yang berbeda. Pada MVP seluruh data ber-currency IDR (DEC-013).

| Besaran | Definisi | Status |
|---|---|---|
| Saldo account (canonical) | Jumlah ledger entries account: credit − debit | APPROVED (DEC-011); representasi opening balance OPEN (DEC-026) |
| Saldo account (tampilan) | `accounts.balance` (stored balance), yang harus selalu sama dengan saldo canonical | APPROVED (DEC-011) |
| Total saldo | Jumlah `accounts.balance` seluruh account aktif (belum soft delete) milik pengguna, per `currency_code` | APPROVED |
| Total pemasukan periode | Jumlah `amount` transaksi `type = income` dengan `occurred_at` dalam periode | Transfer tidak termasuk (DEC-010); perlakuan reversal OPEN (DEC-025); batas periode OPEN (DEC-037) |
| Total pengeluaran periode | Jumlah `amount` transaksi `type = expense` dengan filter yang sama | Sama seperti di atas |
| Arus kas bersih | Total pemasukan − total pengeluaran | Satu rumus untuk Dashboard dan Reports |
| Rekonsiliasi | Hitung ulang saldo canonical dari ledger dan bandingkan dengan `accounts.balance` | APPROVED (DEC-011) |
| Realisasi anggaran | Total pengeluaran pada kategori anggaran dalam periode anggaran | Post-MVP |
| Progres goal | Jumlah saldo account yang ditautkan ke goal, ber-currency sama dengan goal; satu account hanya pada satu goal aktif | APPROVED (DEC-017), Post-MVP |
