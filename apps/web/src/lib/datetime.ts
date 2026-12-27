// Input `datetime-local` dibaca sebagai waktu di zona pengguna, bukan zona browser (DEC-037, DEC-044).

/** Instant sebagai `YYYY-MM-DDTHH:mm` di `timeZone`. */
export function toLocalInput(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}

/** Kebalikan `toLocalInput`: nilai input di `timeZone` menjadi ISO 8601 UTC. */
export function fromLocalInput(value: string, timeZone: string): string {
  const asUtc = Date.parse(`${value}:00Z`);
  const offsetAt = (instant: number) =>
    Date.parse(`${toLocalInput(new Date(instant), timeZone)}:00Z`) - instant;
  // Dua langkah agar benar di sekitar pergantian offset (DST).
  const guess = asUtc - offsetAt(asUtc);
  return new Date(asUtc - offsetAt(guess)).toISOString();
}
