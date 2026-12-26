/** Zona MVP (DEC-037, dijaga CHECK `users.timezone`). Ketiganya tanpa daylight saving. */
const UTC_OFFSETS: Readonly<Record<string, string>> = {
  'Asia/Jakarta': '+07:00',
  'Asia/Makassar': '+08:00',
  'Asia/Jayapura': '+09:00',
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Fungsi canonical batas periode (DEC-037, IB-24): tanggal lokal menjadi rentang instant setengah
 * terbuka `[dateFrom 00:00, (dateTo + 1 hari) 00:00)`.
 */
export function instantRange(
  dates: { dateFrom?: string; dateTo?: string },
  timezone: string,
): { gte?: Date; lt?: Date } {
  const offset = UTC_OFFSETS[timezone];
  if (!offset) {
    throw new Error(`Unsupported timezone: ${timezone}`);
  }
  const startOfDay = (date: string) => new Date(`${date}T00:00:00${offset}`);
  return {
    gte: dates.dateFrom ? startOfDay(dates.dateFrom) : undefined,
    lt: dates.dateTo ? new Date(startOfDay(dates.dateTo).getTime() + DAY_MS) : undefined,
  };
}
