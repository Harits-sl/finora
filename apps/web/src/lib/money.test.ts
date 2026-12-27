import { describe, expect, it } from 'vitest';
import { formatMoney, isZeroAmount, parseAmountInput } from './money';

const plain = (value: string) => value.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('memformat IDR tanpa kehilangan presisi angka besar', () => {
    expect(plain(formatMoney('1250000.0000', 'IDR'))).toBe('Rp 1.250.000');
    expect(plain(formatMoney('999999999999999.9999', 'IDR'))).toBe('Rp 999.999.999.999.999,9999');
    expect(plain(formatMoney('-1500.5000', 'IDR'))).toBe('-Rp 1.500,5');
  });
});

describe('parseAmountInput', () => {
  it.each([
    ['1500000', '1500000'],
    ['1.500.000', '1500000'],
    ['1.500,25', '1500.25'],
    [' 0 ', '0'],
  ])('menerima %s', (input, expected) => {
    expect(parseAmountInput(input)).toBe(expected);
  });

  it.each(['', '-1', '1.5', '1,23456', '1e3', 'Rp100', '1234567890123456'])(
    'menolak "%s"',
    (input) => {
      expect(parseAmountInput(input)).toBeUndefined();
    },
  );
});

it('isZeroAmount hanya benar untuk nol', () => {
  expect(isZeroAmount('0.0000')).toBe(true);
  expect(isZeroAmount('0.0001')).toBe(false);
});
