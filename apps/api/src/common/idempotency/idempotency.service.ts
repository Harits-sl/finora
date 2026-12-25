import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { IdempotencyOperation, Prisma } from '../../generated/prisma/client.js';
import { ApiException } from '../errors/api.exception.js';
import { requestHash } from './canonical-json.js';

export interface IdempotentRequest {
  /** Dari session terverifikasi, tidak pernah dari body (api-overview.md). */
  readonly userId: string;
  readonly operation: IdempotencyOperation;
  readonly key: string;
  /** Body yang sudah lolos validasi DTO (IB-18). */
  readonly body: unknown;
}

export interface IdempotentWorkResult<TBody> {
  readonly resourceId: string;
  /** Body respons `201` yang dikirim ke klien dan disimpan untuk replay. */
  readonly responseBody: TBody;
}

export interface IdempotentOutcome<TBody> {
  readonly responseBody: TBody;
  /** `true` bila respons berasal dari request sebelumnya dengan key yang sama. */
  readonly replayed: boolean;
}

// Hanya respons sukses yang disimpan (IB-19).
const CREATED = 201;

/**
 * Idempotency umum untuk POST pembuatan resource (DEC-033, DEC-047 IB-16 sampai IB-19).
 *
 * - Pekerjaan bisnis dan record idempotency ditulis dalam satu database transaction; bila pekerjaan
 *   gagal (termasuk error bisnis seperti 422), keduanya di-rollback dan retry diproses ulang.
 * - Request bersamaan dengan key yang sama diserialisasi dengan advisory lock transaction-level:
 *   request berikutnya menunggu, lalu me-replay hasil pertama tanpa mengeksekusi ulang.
 * - Unique `(user_id, operation, key)` di database tetap menjadi pengaman terakhir.
 */
@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  async execute<TBody>(
    request: IdempotentRequest,
    work: (tx: Prisma.TransactionClient) => Promise<IdempotentWorkResult<TBody>>,
  ): Promise<IdempotentOutcome<TBody>> {
    const hash = requestHash(request.body);
    const scope = {
      userId: request.userId,
      operation: request.operation,
      key: request.key,
    };

    return this.prisma.$transaction(async (tx) => {
      const lockKey = `idempotency:${scope.userId}:${scope.operation}:${scope.key}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;

      const existing = await tx.idempotencyKey.findUnique({
        where: { userId_operation_key: scope },
        select: { requestHash: true, responseBody: true },
      });
      if (existing) {
        if (existing.requestHash !== hash) {
          throw new ApiException(
            'IDEMPOTENCY_KEY_REUSED',
            'Idempotency-Key was already used with a different request body',
          );
        }
        return { responseBody: existing.responseBody as TBody, replayed: true };
      }

      const result = await work(tx);
      await tx.idempotencyKey.create({
        data: {
          ...scope,
          requestHash: hash,
          resourceId: result.resourceId,
          responseStatus: CREATED,
          responseBody: result.responseBody as Prisma.InputJsonValue,
        },
      });
      return { responseBody: result.responseBody, replayed: false };
    });
  }
}
