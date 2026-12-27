# FINORA — Wireframe Specification

## Tujuan dan ruang lingkup

Dokumen ini mencatat **struktur konten per halaman** secara konseptual: elemen apa yang ada dan urutannya. Bukan gambar wireframe final, bukan spesifikasi pixel-perfect, dan tidak memuat nilai ukuran.

Setiap halaman mengikuti state standar (loading, empty, error, success) yang didefinisikan di `design-system.md`, sehingga tidak diulang per halaman di bawah. Cakupan mengikuti DEC-008.

## App shell

- Sidebar collapsible berisi area navigasi sesuai `ui-ux-guidelines.md`.
- Area konten utama.
- Header/top bar untuk konteks halaman dan aksi global.
- Theme switcher (light/dark).
- Layout adaptif terhadap lebar viewport.

## Authentication (di luar app shell) — Core MVP

Halaman autentikasi tidak memakai sidebar.

- Login: email, password, aksi masuk, tautan ke registrasi dan lupa password.
- Registrasi: nama tampilan, email, password, aksi daftar; setelahnya halaman "Cek email Anda" dengan aksi kirim ulang. Pengguna belum masuk ke aplikasi (DEC-035).
- Verifikasi email: field password pendaftaran dan tombol verifikasi (DEC-056), tautan ke lupa password, serta aksi kirim ulang bila tautan tidak berlaku. Token tidak valid dan kedaluwarsa ditampilkan sebagai satu hasil ("tautan tidak valid atau sudah kedaluwarsa") karena API menjawab keduanya dengan pesan generik yang sama (DEC-050).
- Permintaan reset password: email dan konfirmasi netral tanpa membocorkan apakah email terdaftar.
- Konfirmasi reset password: password baru; informasi bahwa seluruh session aktif akan dicabut.
- Pesan error autentikasi bersifat generik agar tidak mengungkap keberadaan akun.

Login pada akun yang belum terverifikasi dijawab sama dengan password salah (DEC-055). Setelah login gagal, halaman menampilkan pengingat bahwa email harus diverifikasi beserta aksi kirim ulang email verifikasi. Setelah verifikasi berhasil, pengguna diarahkan ke halaman login.

## Dashboard — Core MVP

1. Page heading dan rentang periode.
2. Kartu total saldo, pemasukan, pengeluaran, dan net cashflow.
3. Grafik arus kas.
4. Transaksi terbaru.

## Transactions — Core MVP

- Page heading, tombol tambah transaksi, dan tombol transfer.
- Search dan filter (rentang tanggal, tipe, akun, kategori) selaras dengan parameter pada `../05-api/api-endpoints.md`.
- Tabel/list transaksi dengan penanda transaksi yang sudah direversal.
- Form tambah transaksi (income/expense) dengan input tanggal default "sekarang"; tanggal masa depan tidak dapat dipilih (DEC-044).
- Detail transaksi dengan aksi **Batalkan (reversal)** dan isian alasan wajib; tanpa aksi hapus.
- Pengelolaan kategori diakses dari dalam area Transactions: daftar system categories (dengan aksi sembunyikan/tampilkan, kecuali "Lainnya" yang tidak dapat disembunyikan; DEC-040) dan user categories (tambah, ubah, hapus dengan soft delete).

## Transfers — Core MVP

- Form transfer: rekening sumber, rekening tujuan (hanya milik sendiri dengan currency sama), nominal, tanggal (default "sekarang", tanpa tanggal masa depan; DEC-044), catatan.
- Informasi saldo tersedia di rekening sumber.
- Detail transfer menampilkan kedua sisi dan aksi **Batalkan (reversal)** dengan alasan wajib.

## Accounts — Core MVP

- Ringkasan total saldo.
- Daftar rekening beserta saldonya.
- Aksi tambah dan edit rekening; form memuat nama dan tipe (Tunai, Bank, Dompet digital, Lainnya; DEC-038), dan form tambah juga memuat saldo awal (DEC-026).
- Daftar rekening menampilkan ikon atau label tipe.
- Aksi hapus (soft delete) hanya untuk rekening bersaldo nol; bila saldo bukan nol, tampilkan penjelasan dan tautan ke transfer atau pengeluaran (DEC-032).
- Detail rekening dan riwayat pergerakan saldonya, termasuk baris saldo pembukaan.

## Reports — Optional MVP

- Pemilih rentang tanggal.
- Ringkasan pemasukan/pengeluaran.
- Grafik tren dan breakdown kategori.
- Angka ringkasan konsisten dengan Dashboard untuk periode yang sama.
- Ekspor CSV tidak termasuk MVP (DEC-016).

## Settings — Optional MVP

- Theme preference (light/dark).
- Tautan ke aksi keamanan akun: ubah password dan daftar session aktif dengan aksi cabut. Logikanya milik modul Authentication; halaman keamanan akun termasuk Core MVP karena bagian dari Authentication.

## Budgets — Post-MVP

- Pemilih periode, ringkasan total anggaran dan realisasi, daftar anggaran per kategori, progres dan status.

## Goals — Post-MVP

- Daftar target, progres dari saldo rekening yang ditautkan (DEC-017), form pembuatan dan pembaruan target beserta pemilihan rekening tertaut.

## AI Assistant — Post-MVP

Catatan arah bila kelak dibangun:

- Area percakapan.
- Konteks data yang digunakan harus transparan bagi pengguna.
- Batasan kemampuan dan persetujuan pengguna harus jelas.

## Pekerjaan lanjutan

Buat wireframe visual untuk desktop terlebih dahulu, lalu validasi alur penting (transaksi, transfer, reversal) sebelum implementasi komponen.
