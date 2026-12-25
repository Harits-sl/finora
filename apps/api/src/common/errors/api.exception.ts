import { ERROR_DEFINITIONS, type ErrorCode } from '@finora/contracts';

/**
 * Error yang sengaja dikembalikan ke klien dengan `code` dari katalog DEC-027.
 * Status HTTP dan title diambil dari katalog, sehingga tidak dapat menyimpang per pemanggil.
 */
export class ApiException extends Error {
  readonly status: number;
  readonly title: string;

  constructor(
    readonly code: ErrorCode,
    readonly detail?: string,
    readonly errors?: Record<string, string[]>,
  ) {
    super(detail ?? code);
    this.name = 'ApiException';
    this.status = ERROR_DEFINITIONS[code].status;
    this.title = ERROR_DEFINITIONS[code].title;
  }
}
