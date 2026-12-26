import { Prisma } from '../../generated/prisma/client.js';
import type {
  LedgerDirection,
  LedgerEntryType,
  LedgerSourceType,
} from '../../generated/prisma/client.js';
import type { PostingEntry } from './posting.types.js';

type SourceKey = 'transactionId' | 'transferId' | 'reversalId';

interface Combination {
  readonly sourceType: LedgerSourceType;
  /** `null` = REVERSAL, arah mengikuti entry yang dibalik. */
  readonly direction: LedgerDirection | null;
  readonly sourceKey: SourceKey | null;
}

/** Kombinasi yang diizinkan (DEC-043); CHECK constraint di database menegakkan hal yang sama. */
const COMBINATIONS: Record<LedgerEntryType, Combination> = {
  OPENING_BALANCE: { sourceType: 'ACCOUNT_OPENING', direction: 'CREDIT', sourceKey: null },
  INCOME: { sourceType: 'TRANSACTION', direction: 'CREDIT', sourceKey: 'transactionId' },
  EXPENSE: { sourceType: 'TRANSACTION', direction: 'DEBIT', sourceKey: 'transactionId' },
  TRANSFER_OUT: { sourceType: 'TRANSFER', direction: 'DEBIT', sourceKey: 'transferId' },
  TRANSFER_IN: { sourceType: 'TRANSFER', direction: 'CREDIT', sourceKey: 'transferId' },
  REVERSAL: { sourceType: 'REVERSAL', direction: null, sourceKey: 'reversalId' },
};

const SOURCE_KEYS: readonly SourceKey[] = ['transactionId', 'transferId', 'reversalId'];

// NUMERIC(19,4): maksimum 15 digit integer dan 4 digit desimal (DEC-030).
export const MAX_AMOUNT = new Prisma.Decimal('999999999999999.9999');
const MAX_DECIMAL_PLACES = 4;

/**
 * Kesalahan pemrograman pada modul pemanggil (bukan input pengguna): entry yang bentuknya tidak
 * sah menurut DEC-043. Input pengguna sudah divalidasi DTO sebelum sampai ke posting service.
 */
export class InvalidPostingRequestError extends Error {
  constructor(message: string) {
    super(`Invalid posting request: ${message}`);
    this.name = 'InvalidPostingRequestError';
  }
}

export function isValidMoneyScale(amount: Prisma.Decimal): boolean {
  return (
    amount.isFinite() &&
    amount.decimalPlaces() <= MAX_DECIMAL_PLACES &&
    amount.greaterThan(0) &&
    amount.lessThanOrEqualTo(MAX_AMOUNT)
  );
}

/** Memeriksa bentuk satu entry tanpa menyentuh database. */
export function assertEntryShape(entry: PostingEntry, index: number): void {
  const at = `entries[${index}]`;
  const combination = COMBINATIONS[entry.entryType];
  if (!combination) {
    throw new InvalidPostingRequestError(`${at}: unknown entryType ${String(entry.entryType)}`);
  }
  if (entry.sourceType !== combination.sourceType) {
    throw new InvalidPostingRequestError(
      `${at}: ${entry.entryType} requires sourceType ${combination.sourceType}`,
    );
  }
  if (combination.direction !== null && entry.direction !== combination.direction) {
    throw new InvalidPostingRequestError(
      `${at}: ${entry.entryType} requires direction ${combination.direction}`,
    );
  }
  if (entry.direction !== 'DEBIT' && entry.direction !== 'CREDIT') {
    throw new InvalidPostingRequestError(`${at}: invalid direction`);
  }
  if (!isValidMoneyScale(entry.amount)) {
    throw new InvalidPostingRequestError(
      `${at}: amount must be positive with at most 4 decimals and 15 integer digits`,
    );
  }
  if (!/^[A-Z]{3}$/.test(entry.currencyCode)) {
    throw new InvalidPostingRequestError(`${at}: currencyCode must be 3 uppercase letters`);
  }
  if (Number.isNaN(entry.effectiveAt.getTime())) {
    throw new InvalidPostingRequestError(`${at}: effectiveAt is not a valid date`);
  }
  const provided = SOURCE_KEYS.filter((key) => entry[key] !== undefined);
  const expected = combination.sourceKey;
  const ok =
    expected === null ? provided.length === 0 : provided.length === 1 && provided[0] === expected;
  if (!ok) {
    throw new InvalidPostingRequestError(
      `${at}: ${entry.entryType} requires ${expected ?? 'no source id'}, got [${provided.join(', ')}]`,
    );
  }
}
