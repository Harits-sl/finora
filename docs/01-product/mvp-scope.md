# FINORA — MVP Scope

## Tujuan dan ruang lingkup

Dokumen ini membagi fitur FINORA ke dalam tiga tingkat cakupan: **Core MVP**, **Optional MVP**, dan **Post-MVP**. Urutan pengerjaannya dirinci di `../06-development/development-roadmap.md`; kedua dokumen harus selalu konsisten.

**Status: APPROVED (DEC-008, 20 Desember 2026).** Fitur Post-MVP tidak boleh dimasukkan ke implementasi MVP tanpa persetujuan pengguna.

## Prinsip penentuan MVP

- MVP harus membuktikan alur inti pengelolaan keuangan: catat transaksi dan transfer → lihat posisi keuangan yang akurat.
- Masuknya sebuah modul ke daftar arsitektur bukan alasan untuk memasukkannya ke MVP.
- Data integrity tidak dikorbankan demi kecepatan: ledger, reversal, dan validasi saldo adalah bagian dari Core MVP.

## Pembagian cakupan

### Core MVP

| Modul | Kemampuan | Rujukan |
|---|---|---|
| Authentication | Registrasi, verifikasi email, login, logout, password reset, change password, daftar dan pencabutan session, rate limiting | DEC-009 |
| Accounts | Membuat, melihat, mengubah, dan soft delete rekening bersaldo nol; tipe `CASH`, `BANK`, `E_WALLET`, `OTHER`; saldo awal sebagai opening balance; stored balance + ledger; saldo tidak boleh negatif | DEC-011, DEC-012, DEC-026, DEC-032, DEC-038 |
| Categories (sub-domain Transactions) | System categories + user-created categories; sembunyikan system category (kecuali "Lainnya"); soft delete user category; kategori wajib pada income/expense | DEC-014, DEC-040 |
| Transactions | Mencatat income/expense, melihat dan memfilter daftar, reversal dengan alasan, koreksi melalui reversal + transaksi pengganti | DEC-012 |
| Transfers | Transfer antar rekening milik sendiri dengan currency sama, idempotency key, transfer reversal | DEC-010, DEC-033 |
| Dashboard | Total saldo, pemasukan, pengeluaran, net cashflow, transaksi terbaru | `../03-architecture/module-architecture.md` |

Mata uang MVP hanya IDR; schema tetap menyimpan `currency_code` (DEC-013). Nominal disimpan sebagai `NUMERIC(19,4)` dan dikirim di API sebagai string (DEC-030).

### Optional MVP

Dikerjakan bila kapasitas memungkinkan setelah Core selesai dan stabil.

| Item | Pertimbangan |
|---|---|
| Basic Reports (arus kas dan breakdown kategori) | Memakai canonical business calculations yang sama dengan Dashboard |
| Minimal Settings, termasuk theme preference | Tema light/dark adalah keputusan DEC-004 |

### Post-MVP

| Item | Catatan |
|---|---|
| Budgets | — |
| Goals | Model progres sudah APPROVED: Linked Account Progress (DEC-017) |
| CSV Export | DEC-016 |
| Recurring Transactions | DEC-015 |
| CSV Import | DEC-016 |
| AI Assistant | DEC-006 |
| Native Mobile Application | DEC-003 |
| Social login, MFA/2FA | DEC-009 |
| Kartu kredit sebagai tipe rekening | DEC-038 |
| Multi-currency aktif dan currency conversion | DEC-013 |

## Definisi selesai MVP

- Alur utama dapat digunakan dari awal hingga akhir.
- Tidak ada kebocoran data antar pengguna, dibuktikan dengan pengujian ownership isolation.
- Atomicity, idempotency, concurrency pada pembaruan saldo, dan constraint reversal terbukti lewat integration test berbasis PostgreSQL 18.
- CI memverifikasi bahwa primary key yang dihasilkan database adalah UUID v7 (DEC-031).
- Rekonsiliasi saldo dari ledger menghasilkan nilai yang sama dengan stored balance.
- Validasi dan pesan error jelas pada seluruh form inti.
- Tampilan mendukung light dan dark theme dengan kontras WCAG AA.
- Loading, empty, success, dan error state tersedia pada halaman inti.
- Dokumentasi setup dan deployment tersedia.

## Hal yang masih terbuka

Keputusan OPEN yang memengaruhi detail cakupan MVP tercatat di `../07-decisions/architecture-decision-records.md`, terutama DEC-034 (penyedia email, dibutuhkan Authentication karena verifikasi email wajib sebelum login menurut DEC-035).
