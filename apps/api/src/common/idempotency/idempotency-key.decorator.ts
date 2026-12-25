import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ApiException } from '../errors/api.exception.js';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

// 1–255 karakter ASCII yang terlihat (IB-17).
const KEY_PATTERN = /^[\x21-\x7E]{1,255}$/;

/** Memvalidasi nilai header; tidak ada atau salah format → 400 VALIDATION_ERROR (DEC-027). */
export function parseIdempotencyKey(value: string | string[] | undefined): string {
  if (value === undefined || value === '') {
    throw invalid(`${IDEMPOTENCY_KEY_HEADER} header is required`);
  }
  if (Array.isArray(value) || !KEY_PATTERN.test(value)) {
    throw invalid(
      `${IDEMPOTENCY_KEY_HEADER} must be 1-255 visible ASCII characters without spaces`,
    );
  }
  return value;
}

function invalid(message: string): ApiException {
  return new ApiException('VALIDATION_ERROR', 'Request validation failed', {
    [IDEMPOTENCY_KEY_HEADER]: [message],
  });
}

/** Parameter controller untuk endpoint yang mewajibkan `Idempotency-Key`. */
export const IdempotencyKey = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<Request>();
  return parseIdempotencyKey(request.headers['idempotency-key']);
});
