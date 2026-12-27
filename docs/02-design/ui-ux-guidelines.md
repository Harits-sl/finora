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
- State sidebar (collapsed atau expanded) sebaiknya diingat antar sesi: disimpan di cookie `finora_sidebar` agar render server sama dengan klien (tahap 3.8).
- Sejak tahap 3.8 area login memakai sidebar (≥ 1024px) dan drawer (< 1024px), menggantikan top bar DEC-052. Menu hanya memuat halaman yang sudah ada; sejak tahap 3.9 Transfer dan Kategori diakses lewat tab di area Transaksi.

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
- Pesan error ditampilkan di dekat field terkait berdasarkan nama field pada `errors` di response RFC 9457, dengan bahasa yang menjelaskan cara memperbaikinya. Teksnya ditentukan frontend dari `code` dan nama field; pesan bahasa Inggris dari API tidak ditampilkan (DEC-053).
- Nominal ditampilkan dalam format IDR locale Indonesia; nominal selalu diisi positif, arah uang ditentukan oleh tipe transaksi.
- Input tanggal transaksi dan transfer (DEC-044): default "sekarang"; bila pengguna tidak mengubahnya, `occurredAt` tidak dikirim dan server memakai waktu server. Tanggal di masa depan tidak dapat dipilih; tanggal mundur boleh. Bila server tetap menolak, tampilkan pesan pada field tanggal.
- Waktu ditampilkan dalam zona waktu pengguna (DEC-044), default WIB (`Asia/Jakarta`). Bila Settings dibangun, pilihan zona ditampilkan sebagai WIB, WITA, dan WIT, bukan nama IANA (DEC-037).
- Form pembatalan (reversal) tidak memiliki input tanggal; waktu pembatalan ditentukan server.
- Nominal dari API berupa string empat desimal (DEC-030). Tampilan IDR boleh tanpa desimal (misalnya Rp150.000), tetapi formatting hanya untuk tampilan dan tidak mengubah nilai sumber.
- Frontend tidak menghitung uang dengan JavaScript `number`. Total dan saldo yang ditampilkan berasal dari API.
- Input nominal dikirim ke API sebagai string. Validasi klien menolak lebih dari 4 desimal dan karakter non-angka untuk umpan balik cepat; server tetap memvalidasi ulang.
- Kategori dan rekening hanya menampilkan data milik pengguna yang tersedia (tidak disembunyikan, tidak dihapus).
- Kategori wajib pada form pemasukan dan pengeluaran, dan pilihan kategori difilter sesuai tipe transaksi. "Lainnya" boleh menjadi default; validasi akhir tetap di server (DEC-040).
- Form transfer tidak memiliki field kategori.
- Transaksi dan transfer lama yang kategori atau rekeningnya sudah disembunyikan atau dihapus tetap menampilkan namanya. Data yang dihapus diberi label teks "(dihapus)", bukan hanya warna (DEC-046).
- Nama kategori yang sudah dipakai (`CATEGORY_NAME_TAKEN`) ditampilkan sebagai pesan pada field nama, termasuk bila bentrok dengan kategori bawaan (DEC-046).
- Saldo tidak cukup ditampilkan sebagai pesan yang jelas, termasuk saldo tersedia saat ini.
- Nilai enum dari API (misalnya `EXPENSE`, `E_WALLET`, `DARK`) tidak pernah ditampilkan langsung; UI selalu menampilkan label bahasa Indonesia (DEC-042).
- Form tambah dan edit rekening memuat pilihan tipe: Tunai (`CASH`), Bank (`BANK`), Dompet digital (`E_WALLET`), Lainnya (`OTHER`). Label ditampilkan dalam bahasa Indonesia dan didampingi ikon; nilai enum tidak ditampilkan ke pengguna (DEC-038).
- Form tambah rekening memuat field saldo awal (opsional, default Rp0, tidak boleh negatif). Jelaskan bahwa saldo awal tidak dapat diubah setelah rekening dibuat dan kesalahan dikoreksi melalui transaksi biasa (DEC-026).
- Form edit rekening tidak menampilkan saldo awal sebagai field yang dapat diubah.
- Riwayat rekening menampilkan opening balance sebagai baris "Saldo pembukaan" yang dibedakan dengan label, tanpa aksi edit atau batalkan (DEC-026).
- Aksi hapus rekening (DEC-032): bila saldo bukan nol, jelaskan bahwa saldo harus dikosongkan lebih dulu dan tawarkan jalan pintas ke form transfer atau pengeluaran. Bila respons API berisi `ACCOUNT_BALANCE_NOT_ZERO`, tampilkan penjelasan yang sama. Pemeriksaan di klien hanya untuk umpan balik cepat; server tetap menentukan.
- Konfirmasi hapus rekening menjelaskan bahwa riwayat tetap tersimpan dan rekening tidak bisa dipakai untuk transaksi baru.
- Rekening yang sudah dihapus tidak muncul di pilihan rekening pada form transaksi dan transfer.
- Bila pembatalan ditolak dengan `ACCOUNT_NOT_ACTIVE`, jelaskan bahwa rekening terkait sudah dihapus sehingga transaksi tidak dapat dibatalkan (DEC-046).
- Riwayat saldo rekening dapat memuat saldo historis negatif akibat transaksi yang dicatat mundur. Tampilkan apa adanya dengan tanda minus, bukan hanya dengan warna (DEC-041).

## Pembatalan dan koreksi transaksi

- Transaksi dan transfer tidak memiliki aksi "hapus". Aksi yang tersedia adalah **Batalkan (reversal)** dengan alasan wajib.
- Koreksi ditampilkan sebagai alur "batalkan lalu buat ulang" (reversal + transaksi pengganti), sebagai dua request (DEC-054 tahap 3.9). Bila pengganti gagal disimpan, jelaskan bahwa entri lama sudah dibatalkan dan tawarkan "Lanjutkan koreksi" dengan isian yang tersimpan.
- Transaksi yang sudah direversal ditandai jelas (label, bukan hanya warna) dan tidak dapat direversal lagi.
- Reversal memerlukan konfirmasi eksplisit karena memengaruhi saldo.
- Hanya catatan dan kategori yang dapat diedit langsung (DEC-024). Field lain ditampilkan read-only dengan arahan ke alur "batalkan lalu buat ulang".
- Transaksi yang sudah direversal sepenuhnya read-only, termasuk catatan dan kategori.
- Saat mengubah kategori, beri tahu pengguna bahwa laporan periode lampau ikut berubah. Kategori tidak dapat dikosongkan (DEC-040).

## Dashboard

Informasi MVP:
- Total saldo.
- Total pemasukan, pengeluaran, dan net cashflow dalam periode terpilih.
- Tren arus kas.
- Transaksi terbaru.

Ringkasan anggaran dan goals ditambahkan saat Budgets dan Goals dirilis (Post-MVP).

Angka Dashboard harus identik dengan angka Reports untuk periode yang sama karena keduanya memakai canonical business calculations di `../03-architecture/module-architecture.md`.

## Responsivitas

Web adalah target MVP (DEC-003). Layout harus tetap usable pada viewport tablet dan mobile browser. Pada viewport sempit, sidebar collapsible menjadi mekanisme utama penghematan ruang. Breakpoint mengikuti DEC-020: lebar minimum 360px; di bawah 1024px sidebar menjadi drawer yang dibuka lewat tombol menu (rincian di `design-system.md`).
