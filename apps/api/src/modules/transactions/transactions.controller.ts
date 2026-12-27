import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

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
import { type AuthContext, CurrentAuth } from '../authentication/session-auth.js';
import { CreateReversalRequest } from './dto/create-reversal.request.js';
import { ReversalEnvelope } from './dto/reversal.response.js';
import { CreateTransactionRequest } from './dto/create-transaction.request.js';
import { ListTransactionsQuery } from './dto/list-transactions.query.js';
import { TransactionEnvelope, TransactionListEnvelope } from './dto/transaction.response.js';
import { UpdateTransactionRequest } from './dto/update-transaction.request.js';
import { ReversalsService } from './reversals.service.js';
import { TransactionsService } from './transactions.service.js';

const NOT_FOUND_DETAIL = 'Transaction not found';

/** HTTP concerns saja; aturan bisnis berada di `TransactionsService` (IB-20). */
@ApiTags('Transactions')
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly transactions: TransactionsService,
    private readonly reversals: ReversalsService,
  ) {}

  @Get()
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('VALIDATION_ERROR', 'UNAUTHENTICATED', 'NOT_FOUND', 'RATE_LIMITED')
  @ApiOkResponse({ type: TransactionListEnvelope })
  list(@CurrentAuth() auth: AuthContext, @Query() query: ListTransactionsQuery) {
    return this.transactions.list(auth.userId, query);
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
    'CATEGORY_NOT_AVAILABLE',
    'CATEGORY_TYPE_MISMATCH',
    'RATE_LIMITED',
  )
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: TransactionEnvelope })
  create(
    @CurrentAuth() auth: AuthContext,
    @IdempotencyKey() idempotencyKey: string,
    @Body() body: CreateTransactionRequest,
  ) {
    return this.transactions.create(auth.userId, idempotencyKey, body);
  }

  @Get(':id')
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('UNAUTHENTICATED', 'NOT_FOUND', 'RATE_LIMITED')
  @ApiOkResponse({ type: TransactionEnvelope })
  get(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.transactions.get(auth.userId, requireUuid(id, NOT_FOUND_DETAIL));
  }

  @Patch(':id')
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses(
    'VALIDATION_ERROR',
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'NOT_FOUND',
    'ALREADY_REVERSED',
    'CATEGORY_NOT_AVAILABLE',
    'CATEGORY_TYPE_MISMATCH',
    'RATE_LIMITED',
  )
  @ApiOkResponse({ type: TransactionEnvelope })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() body: UpdateTransactionRequest,
  ) {
    return this.transactions.update(auth.userId, requireUuid(id, NOT_FOUND_DETAIL), body);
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
    return this.reversals.reverseTransaction(
      auth.userId,
      requireUuid(id, NOT_FOUND_DETAIL),
      body.reason,
    );
  }
}
