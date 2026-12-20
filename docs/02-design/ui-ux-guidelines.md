# FINORA — UI/UX Guidelines

## Tujuan dan ruang lingkup

Dokumen ini mengatur perilaku navigasi, pola halaman, dan pola interaksi FINORA. Nilai warna ada di `color-palette.md`; fondasi komponen, token, dan state standar ada di `design-system.md`; struktur per halaman ada di `wireframes.md`.

## Keputusan yang mengikat (DEC-004, DEC-005, DEC-020)

- Mendukung light mode dan dark mode.
- Sidebar dapat di-collapse dan diperluas.
- Gaya visual modern; typography Inter.
- Dashboard menggunakan kepadatan informasi comprehensive.
- Warna brand, primary action, dan accent sesuai `color-palette.md`.
- Kontras teks memenuhi WCAG AA.

## Navigasi

Sidebar utama (area setelah login) pada MVP:

| Area navigasi | Cakupan | Catatan |
|---|---|---|
| Dashboard | Core MVP | Ringkasan lintas domain |
| Transactions | Core MVP | Termasuk pengelolaan kategori |
| Accounts | Core MVP | Saldo dan riwayat per rekening |
| Reports | Optional MVP | Tampil bila dirilis |
| Settings | Optional MVP | Theme preference dan tautan keamanan akun |

Budgets, Goals, dan AI Assistant berstatus Post-MVP (DEC-008) dan tidak tampil di navigasi MVP.

Catatan:

- **Transfers** adalah aksi Core MVP. Usulan penempatan (PROPOSED): aksi "Transfer" tersedia dari area Transactions dan detail Accounts, dan hasilnya tampil di daftar aktivitas.
- **Authentication** tidak muncul di sidebar karena halaman login, registrasi, verifikasi email, dan reset password berada di luar area terautentikasi. Ubah password dan pengelolaan session diakses dari Settings/akun, tetapi logikanya milik modul Authentication.
- Setiap modul dapat memiliki halaman dan subhalaman sendiri. Jangan menempatkan domain lain sebagai sub-area Dashboard.
- State sidebar (collapsed atau expanded) sebaiknya diingat antar sesi; mekanisme penyimpanannya belum ditetapkan.

## Pola halaman

Setiap halaman mendefinisikan:
- Tujuan halaman.
- Breadcrumb atau konteks navigasi bila dibutuhkan.
- Judul dan aksi utama.
- Filter dan kontrol yang relevan.
- Loading, empty, error, dan success state sesuai `design-system.md`.
- Perilaku responsif.

## Formulir dan validasi

- Label field eksplisit; jangan mengandalkan placeholder sebagai label.
- Validasi di klien hanya untuk umpan balik cepat dan **selalu** diulang di server (lihat `../05-api/api-overview.md`). Frontend tidak menjalankan business rule sebagai sumber kebenaran.
- Pesan error ditampilkan di dekat field terkait berdasarkan `errors` pada response RFC 9457, dengan bahasa yang menjelaskan cara memperbaikinya.
- Nominal ditampilkan dalam format IDR locale Indonesia; nominal selalu diisi positif, arah uang ditentukan oleh tipe transaksi.
- Kategori dan rekening hanya menampilkan data milik pengguna yang tersedia (tidak disembunyikan, tidak dihapus).
- Saldo tidak cukup ditampilkan sebagai pesan yang jelas, termasuk saldo tersedia saat ini.

## Pembatalan dan koreksi transaksi

- Transaksi dan transfer tidak memiliki aksi "hapus". Aksi yang tersedia adalah **Batalkan (reversal)** dengan alasan wajib.
- Koreksi ditampilkan sebagai alur "batalkan lalu buat ulang" (reversal + transaksi pengganti).
- Transaksi yang sudah direversal ditandai jelas (label, bukan hanya warna) dan tidak dapat direversal lagi.
- Reversal memerlukan konfirmasi eksplisit karena memengaruhi saldo.
- Field yang boleh diedit langsung tanpa reversal masih OPEN (DEC-024).

## Dashboard

Informasi MVP:
- Total saldo.
- Total pemasukan, pengeluaran, dan net cashflow dalam periode terpilih.
- Tren arus kas.
- Transaksi terbaru.

Ringkasan anggaran dan goals ditambahkan saat Budgets dan Goals dirilis (Post-MVP).

Angka Dashboard harus identik dengan angka Reports untuk periode yang sama karena keduanya memakai canonical business calculations di `../03-architecture/module-architecture.md`.

## Responsivitas

Web adalah target MVP (DEC-003). Layout harus tetap usable pada viewport tablet dan mobile browser. Pada viewport sempit, sidebar collapsible menjadi mekanisme utama penghematan ruang. Nilai breakpoint masih OPEN (DEC-020).
