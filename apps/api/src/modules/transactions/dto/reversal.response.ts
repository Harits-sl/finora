import type { DataEnvelope, ReversalSummary } from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { ReversalSummaryResponse } from './references.response.js';

export class ReversalEnvelope implements DataEnvelope<ReversalSummary> {
  @ApiProperty({ type: ReversalSummaryResponse })
  data!: ReversalSummaryResponse;
}
