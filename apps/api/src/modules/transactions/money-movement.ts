import { ApiException } from '../../common/errors/api.exception.js';
import { Prisma } from '../../generated/prisma/client.js';

// Aturan yang sama untuk income, expense, dan transfer (DEC-030, DEC-044).

export function invalidField(field: string, message: string): ApiException {
  return new ApiException('VALIDATION_ERROR', 'Request validation failed', { [field]: [message] });
}

/** `amount` harus lebih dari 0; `occurredAt` default `now` dan tidak boleh di masa depan. */
export function parseMovement(
  input: { amount: string; occurredAt?: string },
  now: Date,
): { amount: Prisma.Decimal; occurredAt: Date } {
  const amount = new Prisma.Decimal(input.amount);
  if (!amount.greaterThan(0)) {
    throw invalidField('amount', 'amount must be greater than zero');
  }
  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : now;
  if (occurredAt > now) {
    throw invalidField('occurredAt', 'occurredAt must not be in the future');
  }
  return { amount, occurredAt };
}
