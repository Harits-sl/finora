import type { ResourceReference, ReversalSummary } from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';

/** Ringkasan referensi pada respons transaksi dan transfer (P-18). */
export class ResourceReferenceResponse implements ResourceReference {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  isDeleted!: boolean;

  static from(item: { id: string; name: string; deletedAt: Date | null }): ResourceReference {
    return { id: item.id, name: item.name, isDeleted: item.deletedAt !== null };
  }
}

export class ReversalSummaryResponse implements ReversalSummary {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  reason!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  static from(
    reversal: { id: string; reason: string; createdAt: Date } | undefined,
  ): ReversalSummary | null {
    return reversal
      ? { id: reversal.id, reason: reversal.reason, createdAt: reversal.createdAt.toISOString() }
      : null;
  }
}
