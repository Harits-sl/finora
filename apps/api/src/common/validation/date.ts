import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

// Ketat: bentuk ISO 8601 lain lolos `IsISO8601` tetapi menjadi `Invalid Date` di JavaScript.
const INSTANT_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Instant ISO 8601 dengan offset atau `Z`; tanggal tanpa zona ambigu (DEC-044). */
export function IsInstant(): PropertyDecorator {
  return applyDecorators(
    Matches(INSTANT_WITH_OFFSET, {
      message: '$property must be an ISO 8601 instant with offset or Z',
    }),
    IsISO8601({ strict: true, strictSeparator: true }),
  );
}

/** Tanggal lokal `YYYY-MM-DD` yang benar-benar ada (DEC-037). */
export function IsLocalDate(): PropertyDecorator {
  return applyDecorators(
    Matches(LOCAL_DATE, { message: '$property must be a date in YYYY-MM-DD format' }),
    IsISO8601({ strict: true }),
  );
}
