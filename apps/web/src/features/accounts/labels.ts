import type { AccountType, LedgerEntryType } from '@finora/contracts';
import { Banknote, Landmark, Smartphone, Wallet, type LucideIcon } from 'lucide-react';

// Nilai enum tidak pernah ditampilkan langsung (DEC-038, DEC-042).
export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  CASH: 'Tunai',
  BANK: 'Bank',
  E_WALLET: 'Dompet digital',
  OTHER: 'Lainnya',
};

export const ACCOUNT_TYPE_ICONS: Record<AccountType, LucideIcon> = {
  CASH: Banknote,
  BANK: Landmark,
  E_WALLET: Smartphone,
  OTHER: Wallet,
};

export const LEDGER_ENTRY_LABELS: Record<LedgerEntryType, string> = {
  OPENING_BALANCE: 'Saldo pembukaan',
  INCOME: 'Pemasukan',
  EXPENSE: 'Pengeluaran',
  TRANSFER_OUT: 'Transfer keluar',
  TRANSFER_IN: 'Transfer masuk',
  REVERSAL: 'Pembatalan',
};
