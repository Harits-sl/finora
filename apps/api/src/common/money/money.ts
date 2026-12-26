import { Prisma } from '../../generated/prisma/client.js';
import { registerDecorator, type ValidationOptions } from 'class-validator';

/**
 * Nominal request: string desimal dengan maksimum 15 digit integer dan 4 desimal (DEC-030).
 * Tanpa tanda, notasi eksponensial, spasi, `NaN`, atau `Infinity`.
 */
const MONEY_PATTERN = /^\d{1,15}(\.\d{1,4})?$/;

export function isMoneyString(value: unknown): value is string {
  return typeof value === 'string' && MONEY_PATTERN.test(value);
}

/** Nominal untuk API: selalu empat desimal, mis. `"150000.0000"` (DEC-030). */
export function formatMoney(value: Prisma.Decimal): string {
  return value.toFixed(4);
}

/** Validator DTO untuk nominal bertipe string (JSON number ditolak). */
export function IsMoneyString(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyKey) => {
    registerDecorator({
      name: 'isMoneyString',
      target: target.constructor,
      propertyName: propertyKey as string,
      options: {
        message: `${String(propertyKey)} must be a decimal string with at most 15 integer digits and 4 decimals`,
        ...options,
      },
      validator: { validate: isMoneyString },
    });
  };
}
