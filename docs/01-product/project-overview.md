# FINORA — Project Overview

## Ringkasan

FINORA adalah aplikasi **Personal Finance Management** berbasis web untuk membantu individu memahami dan mengelola kondisi keuangan pribadi melalui satu tempat.

Target awal (DEC-021): pengguna individu di Indonesia dengan mata uang utama IDR. Arah produk adalah web-first dengan ruang lingkup MVP (DEC-008); native mobile application ditunda hingga setelah MVP (DEC-003).

## Tujuan produk

- Membantu pengguna mencatat dan meninjau pemasukan, pengeluaran, dan transfer antar rekening.
- Memberikan gambaran kondisi keuangan yang akurat melalui dashboard.
- Membantu pengguna mengelola rekening, serta anggaran dan target keuangan (Post-MVP).
- Menyediakan laporan agar pola keuangan lebih mudah dipahami.
- Menyiapkan fondasi untuk AI Assistant pada pengembangan berikutnya (Post-MVP).

## Prinsip produk

1. **Clarity:** informasi keuangan harus mudah dipahami.
2. **Control:** pengguna tetap memegang kendali atas data dan keputusan keuangannya.
3. **Consistency:** pola interaksi, istilah, dan angka harus konsisten di seluruh aplikasi.
4. **Privacy & security:** data keuangan diperlakukan sebagai data sensitif.
5. **Data integrity:** saldo dan histori finansial selalu dapat dipertanggungjawabkan.
6. **Progressive delivery:** mulai dari MVP, lalu kembangkan berdasarkan kebutuhan nyata.

## Target platform

- MVP: aplikasi web responsif.
- Native mobile: Post-MVP.

## Modul

1. Authentication
2. Accounts
3. Transactions (termasuk Categories)
4. Dashboard
5. Reports
6. Budgets
7. Goals
8. AI Assistant
9. Settings

Tanggung jawab tiap modul dirinci di `../03-architecture/module-architecture.md`, dan cakupan MVP-nya di `mvp-scope.md`. Transfers berada di domain Transactions, sedangkan ledger dan saldo dimiliki Accounts (DEC-023).

## Status

**Status dokumen:** diselaraskan dengan Project Final Rules, 20 Desember 2026.
**Masih terbuka:** model bisnis dan metrik keberhasilan produk (DEC-039).
