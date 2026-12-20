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

## Token awal

```css
:root {
  --color-brand-primary: #2684FF;
  --color-action-primary: #1769D2;
  --color-accent: #39D98A;
}
```

Penamaan token berstatus PROPOSED; struktur token final ditetapkan bersama sisa DEC-020.

## Token yang belum ditetapkan (OPEN, DEC-020)

Tema light dan dark masing-masing memerlukan set lengkap. Daftar berikut belum punya nilai dan tidak boleh diisi secara sepihak di dokumen manapun:

| Kelompok token | Kebutuhan |
|---|---|
| Primary action hover/active | Varian interaksi dari `#1769D2` yang tetap memenuhi AA |
| Accent hover/active | Varian interaksi dari `#39D98A` |
| Background dan surface | Nilai terpisah untuk light dan dark |
| Text primary/secondary | Nilai terpisah untuk light dan dark |
| Border dan divider | Nilai terpisah untuk light dan dark |
| Semantik: success, warning, danger, info | Belum ditentukan; jangan mengasumsikan accent sebagai success |
| Warna grafik dan kategori transaksi | Set kategorikal yang dapat dibedakan di kedua tema |

## Catatan penggunaan

- Jangan menjadikan warna sebagai satu-satunya indikator pemasukan, pengeluaran, atau status; selalu sertakan label, ikon, atau tanda.
- Primary action untuk aksi utama dan tautan; accent untuk penekanan positif. Hindari memakai keduanya secara bersaing dalam satu area.
- Uji kontras seluruh pasangan warna pada kedua tema sebelum dipakai di produksi.
