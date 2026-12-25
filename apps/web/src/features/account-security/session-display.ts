// Tampilan daftar session (wireframe Settings: daftar session aktif dengan aksi cabut).

const BROWSERS: ReadonlyArray<[RegExp, string]> = [
  [/Edg\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

const SYSTEMS: ReadonlyArray<[RegExp, string]> = [
  [/Windows/, 'Windows'],
  [/Android/, 'Android'],
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/**
 * Label perangkat yang mudah dibaca dari header `User-Agent` yang disimpan saat login. Hanya
 * perkiraan untuk tampilan; string lengkap tetap ditampilkan sebagai keterangan.
 */
export function deviceLabel(userAgent: string | null): string {
  if (!userAgent) return 'Perangkat tidak dikenal';
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1];
  if (browser && system) return `${browser} di ${system}`;
  return browser ?? system ?? 'Perangkat tidak dikenal';
}

/** Tanggal dan jam dalam timezone pengguna (DEC-037), format Indonesia. */
export function formatDateTime(iso: string, timeZone: string): string {
  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };
  try {
    return new Intl.DateTimeFormat('id-ID', { ...options, timeZone }).format(date);
  } catch {
    // Timezone tidak dikenal runtime: tampilkan dalam timezone perangkat.
    return new Intl.DateTimeFormat('id-ID', options).format(date);
  }
}
