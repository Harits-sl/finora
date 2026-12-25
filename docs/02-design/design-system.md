# FINORA — Design System

## Tujuan dan ruang lingkup

Dokumen ini mendefinisikan fondasi visual dan prinsip komponen FINORA. Nilai warna tidak ditulis ulang di sini — rujuk `color-palette.md`. Pola halaman dan perilaku navigasi ada di `ui-ux-guidelines.md`.

## Arah visual (APPROVED, DEC-004)

| Aspek | Keputusan |
|---|---|
| Gaya | Modern |
| Tema | Light dan dark |
| Sidebar | Collapsible |
| Kepadatan dashboard | Comprehensive, informasi relatif lengkap tetapi tetap berhierarki |

## Warna

Nilai hex brand didefinisikan di `color-palette.md` (DEC-005).

| Peran | Status | Penggunaan |
|---|---|---|
| Primary brand | APPROVED | Identitas brand, elemen aktif, elemen UI non-teks |
| Primary action | APPROVED | Tombol aksi utama dan tautan; dipilih karena memenuhi kontras AA |
| Accent | APPROVED | Penekanan positif dan aksen |
| Success, Warning, Danger, Info | OPEN (DEC-020) | Status dan tindakan destruktif |
| Neutral | OPEN (DEC-020) | Teks, border, permukaan |

## Tipografi, spacing, radius

| Token | Nilai | Status |
|---|---|---|
| Font family | Inter | APPROVED (DEC-020) |
| Base spacing | 4px; seluruh spacing adalah kelipatan 4px | APPROVED (DEC-020) |
| Card radius | 12px | APPROVED (DEC-020) |
| Input dan button radius | 8px | APPROVED (DEC-020) |
| Large container radius | 16px | APPROVED (DEC-020) |
| Skala tipografi | — | OPEN (DEC-020) |
| Shadow | — | OPEN (DEC-020) |
| Breakpoint | — | OPEN (DEC-020) |

Nilai yang masih OPEN tidak boleh diisi secara ad hoc per halaman, termasuk lewat nilai bawaan shadcn/ui.

Implementasi: Tailwind CSS v4 dengan token di `@theme`, dan komponen shadcn/ui yang disalin ke `apps/web/src/components/ui/` (DEC-051).

## Prinsip komponen

- Gunakan komponen yang konsisten dan dapat digunakan ulang.
- Setiap komponen interaktif memiliki state yang jelas: default, hover, focus, active, disabled, loading, dan error bila relevan.
- Gunakan format angka dan mata uang secara konsisten (IDR, locale Indonesia).
- Jangan mengandalkan warna sebagai satu-satunya indikator status.
- Sediakan empty state dan skeleton/loading state.

## State standar halaman dan komponen

Empat state berikut wajib didefinisikan pada setiap halaman dan komponen pemuat data. Definisi ini dipakai juga oleh `ui-ux-guidelines.md` dan `wireframes.md`.

| State | Ketentuan |
|---|---|
| Loading | Skeleton atau indikator pemuatan, bukan layar kosong |
| Empty | Penjelasan singkat dan satu aksi utama untuk mengisi data |
| Error | Pesan yang dapat dipahami, penyebab bila diketahui, dan aksi coba lagi |
| Success | Konfirmasi singkat setelah aksi tulis berhasil |

## Aksesibilitas (APPROVED: target WCAG AA)

- Kontras teks memenuhi WCAG AA pada tema light maupun dark.
- Primary action memakai warna yang memenuhi kebutuhan kontras (`color-palette.md`).
- Fokus keyboard terlihat jelas dan urutan fokus logis.
- Setiap kontrol memiliki label yang jelas.
- Grafik memiliki ringkasan tekstual atau alternatif non-visual.
- Status tidak disampaikan hanya lewat warna.
