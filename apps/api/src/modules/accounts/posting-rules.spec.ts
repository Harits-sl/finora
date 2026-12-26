import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import {
  InvalidPostingRequestError,
  assertEntryShape,
  isValidMoneyScale,
} from './posting-rules.js';
import type { PostingEntry } from './posting.types.js';

const ID = '019b0000-0000-7000-8000-000000000001';

function entry(overrides: Partial<PostingEntry> = {}): PostingEntry {
  return {
    accountId: ID,
    entryType: 'INCOME',
    sourceType: 'TRANSACTION',
    direction: 'CREDIT',
    amount: new Prisma.Decimal('1000.5'),
    currencyCode: 'IDR',
    transactionId: ID,
    effectiveAt: new Date('2026-12-26T00:00:00Z'),
    ...overrides,
  };
}

describe('isValidMoneyScale (DEC-030)', () => {
  it.each(['0.0001', '1', '150000.0000', '999999999999999.9999'])('menerima %s', (value) => {
    expect(isValidMoneyScale(new Prisma.Decimal(value))).toBe(true);
  });

  it.each(['0', '-1', '0.00001', '1000000000000000', '1e400'])('menolak %s', (value) => {
    expect(isValidMoneyScale(new Prisma.Decimal(value))).toBe(false);
  });

  it('menolak NaN dan Infinity', () => {
    expect(isValidMoneyScale(new Prisma.Decimal(NaN))).toBe(false);
    expect(isValidMoneyScale(new Prisma.Decimal(Infinity))).toBe(false);
  });
});

describe('assertEntryShape (kombinasi DEC-043)', () => {
  it.each<[string, Partial<PostingEntry>]>([
    [
      'OPENING_BALANCE',
      { entryType: 'OPENING_BALANCE', sourceType: 'ACCOUNT_OPENING', transactionId: undefined },
    ],
    ['EXPENSE', { entryType: 'EXPENSE', direction: 'DEBIT' }],
    [
      'TRANSFER_OUT',
      {
        entryType: 'TRANSFER_OUT',
        sourceType: 'TRANSFER',
        direction: 'DEBIT',
        transactionId: undefined,
        transferId: ID,
      },
    ],
    [
      'TRANSFER_IN',
      {
        entryType: 'TRANSFER_IN',
        sourceType: 'TRANSFER',
        direction: 'CREDIT',
        transactionId: undefined,
        transferId: ID,
      },
    ],
    [
      'REVERSAL debit',
      {
        entryType: 'REVERSAL',
        sourceType: 'REVERSAL',
        direction: 'DEBIT',
        transactionId: undefined,
        reversalId: ID,
      },
    ],
    [
      'REVERSAL credit',
      {
        entryType: 'REVERSAL',
        sourceType: 'REVERSAL',
        direction: 'CREDIT',
        transactionId: undefined,
        reversalId: ID,
      },
    ],
  ])('menerima %s yang sah', (_name, overrides) => {
    expect(() => assertEntryShape(entry(overrides), 0)).not.toThrow();
  });

  it.each<[string, Partial<PostingEntry>]>([
    ['INCOME dengan DEBIT', { direction: 'DEBIT' }],
    ['EXPENSE dengan CREDIT', { entryType: 'EXPENSE', direction: 'CREDIT' }],
    [
      'TRANSFER_OUT dengan CREDIT',
      {
        entryType: 'TRANSFER_OUT',
        sourceType: 'TRANSFER',
        direction: 'CREDIT',
        transactionId: undefined,
        transferId: ID,
      },
    ],
    ['INCOME dengan source TRANSFER', { sourceType: 'TRANSFER' }],
    [
      'OPENING_BALANCE dengan DEBIT',
      {
        entryType: 'OPENING_BALANCE',
        sourceType: 'ACCOUNT_OPENING',
        direction: 'DEBIT',
        transactionId: undefined,
      },
    ],
    [
      'OPENING_BALANCE dengan FK sumber',
      { entryType: 'OPENING_BALANCE', sourceType: 'ACCOUNT_OPENING' },
    ],
    ['INCOME tanpa transactionId', { transactionId: undefined }],
    ['INCOME dengan FK sumber ganda', { transferId: ID }],
    ['INCOME dengan FK sumber yang salah', { transactionId: undefined, transferId: ID }],
    [
      'REVERSAL tanpa reversalId',
      { entryType: 'REVERSAL', sourceType: 'REVERSAL', transactionId: undefined },
    ],
    ['nominal nol', { amount: new Prisma.Decimal(0) }],
    ['nominal negatif', { amount: new Prisma.Decimal(-5) }],
    ['nominal lima desimal', { amount: new Prisma.Decimal('1.00001') }],
    ['currency huruf kecil', { currencyCode: 'idr' }],
    ['effectiveAt tidak valid', { effectiveAt: new Date('bukan tanggal') }],
  ])('menolak %s', (_name, overrides) => {
    expect(() => assertEntryShape(entry(overrides), 0)).toThrow(InvalidPostingRequestError);
  });
});
