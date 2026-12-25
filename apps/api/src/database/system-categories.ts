import type { TransactionType } from '../generated/prisma/enums.js';

export interface SystemCategorySeed {
  readonly systemKey: string;
  readonly type: TransactionType;
  readonly name: string;
}

// Daftar seed awal system categories (DEC-046 P-10, DEC-040).
// `systemKey` adalah identitas tetap; `name` boleh diperbaiki lewat seed berikutnya.
export const SYSTEM_CATEGORIES: readonly SystemCategorySeed[] = [
  { type: 'EXPENSE', systemKey: 'FOOD_AND_DRINK', name: 'Makanan & Minuman' },
  { type: 'EXPENSE', systemKey: 'TRANSPORTATION', name: 'Transportasi' },
  { type: 'EXPENSE', systemKey: 'SHOPPING', name: 'Belanja' },
  { type: 'EXPENSE', systemKey: 'BILLS_AND_UTILITIES', name: 'Tagihan & Utilitas' },
  { type: 'EXPENSE', systemKey: 'HOUSING', name: 'Tempat Tinggal' },
  { type: 'EXPENSE', systemKey: 'HEALTH', name: 'Kesehatan' },
  { type: 'EXPENSE', systemKey: 'EDUCATION', name: 'Pendidikan' },
  { type: 'EXPENSE', systemKey: 'ENTERTAINMENT', name: 'Hiburan' },
  { type: 'EXPENSE', systemKey: 'OTHER_EXPENSE', name: 'Lainnya' },
  { type: 'INCOME', systemKey: 'SALARY', name: 'Gaji' },
  { type: 'INCOME', systemKey: 'BONUS', name: 'Bonus' },
  { type: 'INCOME', systemKey: 'BUSINESS', name: 'Usaha & Freelance' },
  { type: 'INCOME', systemKey: 'GIFT', name: 'Hadiah' },
  { type: 'INCOME', systemKey: 'OTHER_INCOME', name: 'Lainnya' },
];
