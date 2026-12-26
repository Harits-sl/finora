import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ERROR_DEFINITIONS, type ErrorCode, type ProblemDetails } from '@finora/contracts';
import type { Response } from 'express';
import { ApiException } from './api.exception.js';

export const PROBLEM_JSON = 'application/problem+json';

/**
 * Mengubah setiap error menjadi RFC 9457 Problem Details dengan `code` stabil (DEC-018, DEC-027).
 * Detail internal (pesan error tak terduga, stack trace, query) tidak pernah dikirim ke klien.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const problem = this.toProblem(exception);
    if (problem.status >= 500) {
      this.logger.error(
        exception instanceof Error ? (exception.stack ?? exception.message) : exception,
      );
    }
    response.status(problem.status).type(PROBLEM_JSON).json(problem);
  }

  private toProblem(exception: unknown): ProblemDetails {
    if (exception instanceof ApiException) {
      return problem(exception.code, exception.detail, exception.errors);
    }
    const status = httpStatusOf(exception);
    if (status === HttpStatus.NOT_FOUND) {
      return problem('NOT_FOUND', 'Resource not found');
    }
    if (status === HttpStatus.UNAUTHORIZED) {
      return problem('UNAUTHENTICATED', 'Authentication required');
    }
    if (status === HttpStatus.TOO_MANY_REQUESTS) {
      return problem('RATE_LIMITED');
    }
    // Kesalahan bentuk request lain dari framework (JSON rusak, body terlalu besar, dsb.):
    // DEC-027 memetakan input yang salah bentuk ke 400 VALIDATION_ERROR.
    if (status !== undefined && status >= 400 && status < 500) {
      return problem('VALIDATION_ERROR', 'Request is malformed');
    }
    return problem('INTERNAL_ERROR', 'An unexpected error occurred');
  }
}

function problem(
  code: ErrorCode,
  detail?: string,
  errors?: Record<string, string[]>,
): ProblemDetails {
  const definition = ERROR_DEFINITIONS[code];
  return {
    type: 'about:blank',
    title: definition.title,
    status: definition.status,
    code,
    ...(detail === undefined ? {} : { detail }),
    ...(errors === undefined ? {} : { errors }),
  };
}

/** Status dari HttpException NestJS atau error body-parser Express (`status`/`statusCode`). */
function httpStatusOf(exception: unknown): number | undefined {
  if (exception instanceof HttpException) {
    return exception.getStatus();
  }
  if (typeof exception === 'object' && exception !== null) {
    const candidate =
      (exception as { status?: unknown }).status ??
      (exception as { statusCode?: unknown }).statusCode;
    if (typeof candidate === 'number') {
      return candidate;
    }
  }
  return undefined;
}
