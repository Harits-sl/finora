// Uang tidak pernah menjadi `number` di frontend (DEC-030): API mengirim dan menerima string.

const formatters = new Map<string, Intl.NumberFormat>();

/** `"1250000.0000"` → `Rp 1.250.000`. `Intl` membaca string desimal tanpa mengubahnya ke `number`. */
export function formatMoney(amount: string, currencyCode: string): string {
  let formatter = formatters.get(currencyCode);
  if (!formatter) {
    formatter = new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    });
    formatters.set(currencyCode, formatter);
  }
  return formatter.format(amount as `${number}`);
}

/** Titik hanya sebagai pemisah ribuan yang utuh, koma sebagai desimal; "1.5" ditolak (ambigu). */
const AMOUNT_INPUT = /^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,4})?$/;

/** Input pengguna gaya Indonesia menjadi string API, atau `undefined` bila tidak sah. */
export function parseAmountInput(input: string): string | undefined {
  const value = input.trim();
  if (!AMOUNT_INPUT.test(value)) return undefined;
  const normalized = value.replaceAll('.', '').replace(',', '.');
  const [integer = ''] = normalized.split('.');
  return integer.length <= 15 ? normalized : undefined;
}

export function isZeroAmount(amount: string): boolean {
  return /^-?0+(?:\.0+)?$/.test(amount);
}
