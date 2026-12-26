/**
 * Teks satu baris (DEC-050): tanpa karakter kontrol maupun pemisah baris U+2028/U+2029.
 * Dipakai untuk `name` rekening dan `displayName`; bangun dengan flag `u`.
 */
export const SINGLE_LINE_TEXT_PATTERN = String.raw`^[^\u0000-\u001F\u007F-\u009F\u2028\u2029]*$`;
