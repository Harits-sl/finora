import { applyDecorators } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { ERROR_DEFINITIONS, type ErrorCode, type ProblemDetails } from '@finora/contracts';
import { PROBLEM_JSON } from './problem-details.filter.js';

/** Skema OpenAPI untuk RFC 9457 Problem Details (DEC-018, DEC-027). */
export class ProblemDetailsSchema implements ProblemDetails {
  @ApiProperty({ enum: ['about:blank'] })
  type!: 'about:blank';

  @ApiProperty({ example: 'Validation Error' })
  title!: string;

  @ApiProperty({ example: 400 })
  status!: number;

  @ApiProperty({ enum: Object.keys(ERROR_DEFINITIONS), example: 'VALIDATION_ERROR' })
  code!: ErrorCode;

  @ApiPropertyOptional({ example: 'Request validation failed' })
  detail?: string;

  @ApiPropertyOptional({
    description: 'Hanya untuk VALIDATION_ERROR; kunci = nama field request',
    type: 'object',
    additionalProperties: { type: 'array', items: { type: 'string' } },
    example: { email: ['email must be an email'] },
  })
  errors?: Record<string, string[]>;
}

/**
 * Mendokumentasikan respons error endpoint sebagai `application/problem+json`. Code dengan
 * status yang sama digabung menjadi satu respons; status diambil dari katalog error.
 */
export function ApiProblemResponses(...codes: ErrorCode[]): MethodDecorator & ClassDecorator {
  const byStatus = new Map<number, ErrorCode[]>();
  for (const code of codes) {
    const status = ERROR_DEFINITIONS[code].status;
    byStatus.set(status, [...(byStatus.get(status) ?? []), code]);
  }
  return applyDecorators(
    ApiExtraModels(ProblemDetailsSchema),
    ...[...byStatus].map(([status, statusCodes]) =>
      ApiResponse({
        status,
        description: statusCodes.join(', '),
        content: { [PROBLEM_JSON]: { schema: { $ref: getSchemaPath(ProblemDetailsSchema) } } },
      }),
    ),
  );
}
