# Product Requirements Document (PRD)

## 1. Tujuan dokumen

Dokumen ini menjadi acuan kebutuhan produk FINORA. Business rules yang mengikat bersumber dari Project Final Rules (`../../CLAUDE.md`) dan ADR (`../07-decisions/architecture-decision-records.md`).

## 2. Latar belakang

Pengguna membutuhkan cara terpusat untuk mencatat transaksi dan memahami arus keuangan pribadi. FINORA adalah aplikasi web pengelolaan keuangan pribadi dengan pengalaman modern, ringkasan yang informatif, dan data keuangan yang akurat.

## 3. Sasaran produk

- Memungkinkan pengguna melihat ringkasan kondisi keuangan.
- Memudahkan pencatatan dan peninjauan transaksi serta transfer antar rekening.
- Menjamin saldo rekening akurat dan dapat direkonsiliasi.
- Menyediakan laporan keuangan yang mudah dipahami.
- Mendukung pengelolaan anggaran dan pencapaian tujuan keuangan (Post-MVP).

## 4. Pengguna sasaran

**APPROVED (DEC-021):** pengguna individu, pasar awal Indonesia, mata uang IDR.

Hipotesis segmen yang perlu divalidasi ada di `user-personas.md`. Model bisnis dan metrik keberhasilan masih OPEN (DEC-039).

## 5. Modul dan kebutuhan

Daftar modul mengikuti `../03-architecture/module-architecture.md`. Cakupan MVP tiap modul ada di `mvp-scope.md`.

### Authentication (Core MVP)
- Registrasi dengan email/password dan verifikasi email.
- Login, logout (mencabut session perangkat saat ini), password reset, change password.
- Melihat dan mencabut session di perangkat lain.
- Password reset mencabut seluruh session aktif.
- Modul tersendiri, bukan bagian dari Settings.
- Akses sebelum email terverifikasi: OPEN (DEC-035).

### Accounts (Core MVP)
- Mengelola rekening keuangan dan melihat saldo per rekening.
- Riwayat pergerakan saldo per rekening (ledger).
- Saldo tidak boleh negatif.
- Penghapusan memakai soft delete; aturan untuk rekening bersaldo OPEN (DEC-032).

### Transactions dan Categories (Core MVP)
- Mencatat pemasukan dan pengeluaran; pengeluaran ditolak bila saldo tidak mencukupi.
- Menampilkan, mencari, dan memfilter daftar transaksi.
- Membatalkan transaksi melalui reversal dengan alasan wajib; satu transaksi hanya dapat direversal sekali.
- Koreksi dilakukan dengan reversal dan membuat transaksi pengganti. Transaksi tidak dihapus langsung.
- Kategori hybrid: system categories (dapat disembunyikan) dan user-created categories (soft delete).
- Field yang boleh diedit tanpa reversal: OPEN (DEC-024).

### Transfers (Core MVP)
- Memindahkan saldo antar dua rekening milik sendiri dengan currency yang sama.
- Ditolak bila saldo rekening sumber tidak mencukupi.
- Retry tidak menghasilkan transfer ganda (idempotency key).
- Transfer dapat direversal; kedua sisi dibalik bersamaan.
- Transfer tidak dihitung sebagai pemasukan maupun pengeluaran.

### Dashboard (Core MVP)
- Ringkasan total saldo, pemasukan, pengeluaran, dan net cashflow pada periode terpilih.
- Visualisasi tren dan aktivitas terbaru; pintasan ke aktivitas utama.
- Hanya mengonsumsi ringkasan dari domain lain; bukan pemilik data.

### Reports (Optional MVP)
- Ringkasan pemasukan dan pengeluaran, tren berdasarkan periode dan kategori, filter rentang tanggal.
- Angka Reports dan Dashboard untuk periode yang sama wajib identik karena memakai canonical business calculations yang sama.

### Settings (Optional MVP)
- Minimal: theme preference (light/dark).
- Menautkan ke aksi keamanan akun; logika identitas tetap milik Authentication.

### Budgets (Post-MVP)
- Anggaran berdasarkan periode dan kategori, perbandingan realisasi, dan peringatan batas.

### Goals (Post-MVP)
- Target keuangan dengan nilai target dan tenggat.
- Progres dihitung dari saldo rekening yang ditautkan (DEC-017).

### AI Assistant (Post-MVP)
- Ruang lingkup, batasan, privasi, dan integrasi belum ditentukan.
- Tidak boleh mengambil keputusan finansial atau melakukan tindakan tanpa persetujuan pengguna.

## 6. Kebutuhan non-fungsional

- Data integrity: ledger sebagai source of truth, pembaruan saldo atomik dan aman terhadap concurrency.
- Keamanan: session cookie aman, CSRF protection, Argon2id, rate limiting, pemeriksaan ownership pada setiap akses resource.
- Validasi input di klien untuk pengalaman pengguna dan selalu diulang di server.
- Penanganan error konsisten mengikuti RFC 9457.
- Desain responsif untuk browser desktop dan layar yang lebih kecil.
- Aksesibilitas: kontras WCAG AA, label, navigasi keyboard, status tidak hanya lewat warna.
- Backup, pemulihan, logging, dan retensi data dirancang sebelum produksi.

## 7. Di luar cakupan

- Integrasi bank otomatis.
- Pembayaran atau pemindahan uang riil.
- Fitur atau rekomendasi investasi.
- Fitur AI yang bertindak otomatis.
- Currency conversion.
- Seluruh item Post-MVP pada `mvp-scope.md`.

## 8. Kriteria penerimaan tingkat produk

- Pengguna dapat mengakses aplikasi melalui web.
- Alur inti pencatatan transaksi, transfer, dan reversal dapat diselesaikan.
- Pengguna dapat melihat ringkasan transaksi dan kondisi keuangan yang akurat.
- Data antar pengguna terisolasi dengan benar.
- Validasi, error state, dan empty state tersedia.
- Pengujian keamanan, integritas data, dan fungsional dasar lulus.

## 9. Pertanyaan terbuka

Seluruh pertanyaan terbuka tercatat di ADR Bagian 2 (DEC-023 sampai DEC-040).
