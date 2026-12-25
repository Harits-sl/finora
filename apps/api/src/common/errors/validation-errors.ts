import type { ValidationError } from 'class-validator';
import { ApiException } from './api.exception.js';

/**
 * Mengubah hasil class-validator menjadi `400 VALIDATION_ERROR` dengan peta `errors`.
 * Kunci = path field request (`amount`, `items.0.amount`), sesuai DEC-028.
 */
export function toValidationException(validationErrors: ValidationError[]): ApiException {
  const errors: Record<string, string[]> = {};
  collect(validationErrors, '', errors);
  return new ApiException('VALIDATION_ERROR', 'Request validation failed', errors);
}

function collect(
  validationErrors: ValidationError[],
  parentPath: string,
  errors: Record<string, string[]>,
): void {
  for (const error of validationErrors) {
    const path = parentPath ? `${parentPath}.${error.property}` : error.property;
    if (error.constraints) {
      errors[path] = [...(errors[path] ?? []), ...Object.values(error.constraints)];
    }
    if (error.children && error.children.length > 0) {
      collect(error.children, path, errors);
    }
  }
}
