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
| Success, Warning, Danger, Info | APPROVED (DEC-020) | Status dan tindakan destruktif; terpisah dari accent |
| Neutral | APPROVED (DEC-020) | Teks, border, permukaan |
| Warna grafik dan kategori | OPEN (DEC-020) | Ditetapkan pada fase Dashboard |

## Tipografi, spacing, radius

| Token | Nilai | Status |
|---|---|---|
| Font family | Inter | APPROVED (DEC-020) |
| Base spacing | 4px; seluruh spacing adalah kelipatan 4px | APPROVED (DEC-020) |
| Card radius | 12px | APPROVED (DEC-020) |
| Input dan button radius | 8px | APPROVED (DEC-020) |
| Large container radius | 16px | APPROVED (DEC-020) |
| Skala tipografi | Lihat tabel di bawah | APPROVED (DEC-020) |
| Shadow | Lihat tabel di bawah | APPROVED (DEC-020) |
| Breakpoint | Lihat bagian di bawah | APPROVED (DEC-020) |

### Skala tipografi (APPROVED, DEC-020, 25 Desember 2026)

| Token | Ukuran / line-height | Pemakaian |
|---|---|---|
| `xs` | 12 / 16px | Label sekunder, badge; bukan teks utama |
| `sm` | 14 / 20px | Teks tabel, form, sidebar; ukuran minimum teks isi |
| `base` | 16 / 24px | Teks isi |
| `lg` | 18 / 28px | Subjudul |
| `xl` | 20 / 28px | Judul card |
| `2xl` | 24 / 32px | Judul halaman |
| `3xl` | 30 / 36px | Angka utama dashboard (saldo total) |

- Ketebalan font: 400, 500, 600, 700.
- Angka keuangan memakai `font-variant-numeric: tabular-nums` (Tailwind `tabular-nums`) agar digit sejajar dan nominal tidak bergeser.

### Shadow (APPROVED, DEC-020, 25 Desember 2026)

| Token | Nilai light | Pemakaian |
|---|---|---|
| `shadow-sm` | `0 1px 2px rgb(15 23 42 / 0.06)` | Card |
| `shadow-md` | `0 4px 12px rgb(15 23 42 / 0.08)` | Dropdown, popover |
| `shadow-lg` | `0 12px 32px rgb(15 23 42 / 0.12)` | Dialog |

Dark mode: card dibedakan dengan `border` dan `surface`, tanpa shadow; overlay (dropdown, popover, dialog) memakai bayangan `rgb(0 0 0 / 0.5)` dengan ukuran yang sama.

### Breakpoint (APPROVED, DEC-020, 25 Desember 2026)

- Nilai bawaan Tailwind: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px.
- Lebar minimum yang didukung: 360px.
- Sidebar: tampil dan dapat diciutkan pada lebar ≥ 1024px (`lg`); di bawahnya menjadi drawer yang dibuka lewat tombol menu.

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
