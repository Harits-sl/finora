/**
 * Nama yang diketik pengguna: `displayName` serta `name` rekening dan kategori (DEC-050). Satu
 * baris, tanpa karakter kontrol, karakter tak terlihat (format), maupun emoji. `©`, `®`, dan `™`
 * tetap boleh. Bangun dengan flag `u`.
 */
export const NAME_PATTERN = String.raw`^(?:(?![\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3\uFE0F])[\s\S]|[©®™])*$`;
