# FINORA — Color Palette

## Tujuan dan ruang lingkup

Dokumen ini adalah rujukan tunggal untuk **nilai warna** FINORA. Dokumen desain lain (`design-system.md`, `ui-ux-guidelines.md`, `wireframes.md`) boleh menyebut peran warna, tetapi tidak boleh mendefinisikan nilai hex sendiri.

## Brand colors (APPROVED, DEC-005)

| Nama | Hex | Peran |
|---|---|---|
| Primary brand | `#2684FF` | Identitas brand, elemen aktif, ilustrasi, elemen UI non-teks |
| Primary action | `#1769D2` | Tombol aksi utama, tautan teks di light mode |
| Accent | `#39D98A` | Penekanan positif dan aksen |

Ketiga nilai ini terkunci dan tidak boleh diubah tanpa persetujuan pengguna.

## Kontras (WCAG AA)

Rasio kontras dihitung dengan rumus relative luminance WCAG 2.x:

| Pasangan | Rasio | Penggunaan yang memenuhi AA |
|---|---|---|
| `#1769D2` dengan teks putih | 5.27:1 | Teks normal: memenuhi (≥ 4.5:1) |
| `#2684FF` di atas putih | 3.60:1 | Hanya teks besar dan komponen UI non-teks (≥ 3:1); **tidak** untuk teks normal |
| `#2684FF` di atas hitam | 5.83:1 | Teks normal pada latar sangat gelap: memenuhi |
| `#39D98A` di atas putih | 1.83:1 | **Tidak** memenuhi untuk teks maupun komponen UI di light mode |
| `#39D98A` di atas hitam | 11.47:1 | Teks normal pada latar sangat gelap: memenuhi |

Rasio terhadap putih/hitam murni adalah batas acuan. Rasio aktual harus diuji ulang terhadap nilai background dan surface final setiap tema.

## Token warna tema (APPROVED, DEC-020, 25 Desember 2026)

Kontras dihitung dengan rumus WCAG 2.x terhadap latar tempat token dipakai; kolom kontras menyebut nilai terendah di antara latar yang diizinkan.

### Netral

| Token | Light | Dark | Kontras terendah (light / dark) |
|---|---|---|---|
| `background` (latar halaman) | `#F8FAFC` | `#020617` | — |
| `surface` (card, panel) | `#FFFFFF` | `#0F172A` | — |
| `surface-muted` | `#F1F5F9` | `#1E293B` | — |
| `text-primary` | `#0F172A` | `#F1F5F9` | 17.06 / 16.30 |
| `text-secondary` | `#475569` | `#CBD5E1` | 6.92 / 9.85 |
| `text-muted` (placeholder, keterangan) | `#64748B` | `#94A3B8` | 4.55 / 5.71 |
| `border` (dekoratif, divider) | `#E2E8F0` | `#334155` | dekoratif |
| `border-input` (batas komponen input) | `#8792A2` | `#64748B` | 3.01 / 3.75 (komponen UI ≥ 3:1) |

### Aksi dan fokus

| Token | Light | Dark | Kontras |
|---|---|---|---|
| `action` (latar tombol utama, teks putih) | `#1769D2` | `#1769D2` | 5.27 |
| `action-hover` | `#1458B4` | `#1458B4` | 6.81 |
| `action-active` | `#104A96` | `#104A96` | 8.60 |
| `link` | `#1769D2` | `#5B9FFF` | ≥ 4.81 / ≥ 5.47 |
| `focus-ring` | `#2684FF` | `#2684FF` | 3.60 / 4.95 (komponen UI ≥ 3:1) |
| `accent` (latar, teks `accent-foreground`) | `#39D98A` | `#39D98A` | 8.11 |
| `accent-hover` | `#2CC47A` | `#2CC47A` | 6.57 |
| `accent-foreground` | `#052E1C` | `#052E1C` | — |

### Semantik

| Peran | Teks (light / dark) | Latar lembut (light / dark) | Solid light (teks di atasnya) | Kontras terendah |
|---|---|---|---|---|
| `success` | `#15803D` / `#4ADE80` | `#F0FDF4` / `#052E16` | `#15803D` (putih) | 4.79 |
| `warning` | `#B45309` / `#FBBF24` | `#FFFBEB` / `#451A03` | `#F59E0B` (`#451A03`) | 4.84 |
| `danger` | `#B91C1C` / `#F87171` | `#FEF2F2` / `#450A0A` | `#DC2626` (putih), hover `#B91C1C` | 4.83 |
| `info` | `#0369A1` / `#38BDF8` | `#F0F9FF` / `#082F49` | `#0369A1` (putih) | 5.57 |

Accent bukan warna success.

### Aturan pemakaian token

1. `text-muted` light tidak dipakai di atas `surface-muted` (4.34:1); pakai `text-secondary`.
2. `#2684FF` dan accent tidak dipakai untuk teks normal di light mode. Tautan dark mode memakai `#5B9FFF`, karena `#2684FF` hanya 4.06:1 di atas `surface-muted` dark.
3. Pasangan warna di luar tabel ini wajib dihitung kontrasnya dan disetujui sebelum dipakai.
4. Di `apps/web`, token ditulis sebagai CSS variable di `@theme` Tailwind v4 dan dipetakan ke variabel shadcn/ui (DEC-051).

## Token yang belum ditetapkan (OPEN, DEC-020)

| Kelompok token | Kebutuhan |
|---|---|
| Warna grafik dan kategori transaksi | Set kategorikal yang dapat dibedakan di kedua tema; ditetapkan pada fase Dashboard |

## Catatan penggunaan

- Jangan menjadikan warna sebagai satu-satunya indikator pemasukan, pengeluaran, atau status; selalu sertakan label, ikon, atau tanda.
- Primary action untuk aksi utama dan tautan; accent untuk penekanan positif. Hindari memakai keduanya secara bersaing dalam satu area.
- Uji kontras seluruh pasangan warna pada kedua tema sebelum dipakai di produksi.
