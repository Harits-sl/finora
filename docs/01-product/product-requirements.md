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
- Mengelola rekening keuangan dan melihat saldo per rekening. Tipe rekening: tunai, bank, dompet digital, dan lainnya. Kartu kredit tidak didukung di MVP, karena saldo rekening tidak boleh negatif (DEC-038).
- Riwayat pergerakan saldo per rekening (ledger).
- Saldo awal diisi saat rekening dibuat (opsional, default Rp0) dan dicatat sebagai opening balance di ledger. Saldo awal tidak dihitung sebagai pemasukan, tidak dapat diedit, dan dikoreksi melalui transaksi biasa (DEC-026).
- Saldo aktual saat ini tidak boleh negatif. Transaksi boleh dicatat mundur; riwayat saldo dapat menampilkan saldo negatif di masa lalu (DEC-041).
- Penghapusan memakai soft delete dan hanya diizinkan bila saldo rekening nol. Pengguna mengosongkan saldo lebih dulu lewat transfer atau pengeluaran. Riwayat rekening tetap disimpan, dan rekening yang dihapus tidak bisa dipakai untuk transaksi baru (DEC-032).

### Transactions dan Categories (Core MVP)
- Mencatat pemasukan dan pengeluaran; pengeluaran ditolak bila saldo tidak mencukupi.
- Menampilkan, mencari, dan memfilter daftar transaksi.
- Membatalkan transaksi melalui reversal dengan alasan wajib; satu transaksi hanya dapat direversal sekali.
- Koreksi dilakukan dengan reversal dan membuat transaksi pengganti. Transaksi tidak dihapus langsung.
- Kategori hybrid: system categories (dapat disembunyikan) dan user-created categories (soft delete).
- Setiap pemasukan dan pengeluaran wajib memiliki kategori yang tipenya cocok. Kategori sistem "Lainnya" tersedia untuk pemasukan dan pengeluaran, serta tidak dapat dihapus atau disembunyikan. Transfer dan saldo awal tidak memiliki kategori (DEC-040).
- Hanya `note` dan kategori yang dapat diedit langsung, dan hanya selama transaksi belum direversal; perubahan kategori ikut mengubah laporan historis (DEC-024).

### Transfers (Core MVP)
- Memindahkan saldo antar dua rekening milik sendiri dengan currency yang sama.
- Ditolak bila saldo rekening sumber tidak mencukupi.
- Retry tidak menghasilkan transfer ganda (idempotency key). Perlindungan yang sama berlaku untuk pembuatan transaksi dan rekening (DEC-033).
- Transfer dapat direversal; kedua sisi dibalik bersamaan.
- Transfer tidak dihitung sebagai pemasukan maupun pengeluaran.

### Dashboard (Core MVP)
- Ringkasan total saldo, pemasukan, pengeluaran, dan net cashflow pada periode terpilih.
- Visualisasi tren dan aktivitas terbaru; pintasan ke aktivitas utama.
- Hanya mengonsumsi ringkasan dari domain lain; bukan pemilik data.

### Reports (Optional MVP)
- Ringkasan pemasukan dan pengeluaran, tren berdasarkan periode dan kategori, filter rentang tanggal.
- Angka Reports dan Dashboard untuk periode yang sama wajib identik karena memakai canonical business calculations yang sama.
- Transaksi yang dibatalkan (reversal) dikeluarkan dari periode aslinya, sehingga laporan periode lampau dapat berubah (DEC-025).
- Laporan aktivitas transaksi berbeda dari riwayat saldo rekening: riwayat saldo mengikuti waktu pergerakan saldo sebenarnya.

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

Seluruh pertanyaan terbuka tercatat di ADR Bagian 2 (DEC-027 sampai DEC-029, DEC-034 sampai DEC-037, dan DEC-039).
