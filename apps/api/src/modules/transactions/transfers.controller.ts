import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';

import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { ApiProblemResponses } from '../../common/errors/api-problem-responses.js';
import { CSRF_SECURITY, SESSION_SECURITY } from '../../common/http/configure-app.js';
import { requireUuid } from '../../common/http/require-uuid.js';
import {
  IDEMPOTENCY_KEY_HEADER,
  IdempotencyKey,
} from '../../common/idempotency/idempotency-key.decorator.js';
import { PaginationQuery } from '../../common/pagination/pagination.js';
import { type AuthContext, CurrentAuth } from '../authentication/session-auth.js';
import { CreateReversalRequest } from './dto/create-reversal.request.js';
import { ReversalEnvelope } from './dto/reversal.response.js';
import { CreateTransferRequest } from './dto/create-transfer.request.js';
import { TransferEnvelope, TransferListEnvelope } from './dto/transfer.response.js';
import { ReversalsService } from './reversals.service.js';
import { TransfersService } from './transfers.service.js';

/** HTTP concerns saja; aturan bisnis berada di `TransfersService` (IB-20). */
@ApiTags('Transfers')
@Controller('transfers')
export class TransfersController {
  constructor(
    private readonly transfers: TransfersService,
    private readonly reversals: ReversalsService,
  ) {}

  @Get()
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('VALIDATION_ERROR', 'UNAUTHENTICATED', 'RATE_LIMITED')
  @ApiOkResponse({ type: TransferListEnvelope })
  list(@CurrentAuth() auth: AuthContext, @Query() query: PaginationQuery) {
    return this.transfers.list(auth.userId, query);
  }

  @Post()
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiHeader({ name: IDEMPOTENCY_KEY_HEADER, required: true })
  @ApiProblemResponses(
    'VALIDATION_ERROR',
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'NOT_FOUND',
    'IDEMPOTENCY_KEY_REUSED',
    'INSUFFICIENT_BALANCE',
    'ACCOUNT_NOT_ACTIVE',
    'CURRENCY_MISMATCH',
    'RATE_LIMITED',
  )
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: TransferEnvelope })
  create(
    @CurrentAuth() auth: AuthContext,
    @IdempotencyKey() idempotencyKey: string,
    @Body() body: CreateTransferRequest,
  ) {
    return this.transfers.create(auth.userId, idempotencyKey, body);
  }

  @Get(':id')
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('UNAUTHENTICATED', 'NOT_FOUND', 'RATE_LIMITED')
  @ApiOkResponse({ type: TransferEnvelope })
  get(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.transfers.get(auth.userId, requireUuid(id, 'Transfer not found'));
  }

  @Post(':id/reversal')
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses(
    'VALIDATION_ERROR',
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'NOT_FOUND',
    'ALREADY_REVERSED',
    'INSUFFICIENT_BALANCE',
    'ACCOUNT_NOT_ACTIVE',
    'RATE_LIMITED',
  )
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: ReversalEnvelope })
  reverse(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() body: CreateReversalRequest,
  ) {
    return this.reversals.reverseTransfer(
      auth.userId,
      requireUuid(id, 'Transfer not found'),
      body.reason,
    );
  }
}
