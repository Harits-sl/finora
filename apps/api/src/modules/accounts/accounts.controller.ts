import {
  Body,
  Controller,
  Delete,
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
  ApiNoContentResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import { ApiProblemResponses } from '../../common/errors/api-problem-responses.js';
import { ApiException } from '../../common/errors/api.exception.js';
import { CSRF_SECURITY, SESSION_SECURITY } from '../../common/http/configure-app.js';
import {
  IDEMPOTENCY_KEY_HEADER,
  IdempotencyKey,
} from '../../common/idempotency/idempotency-key.decorator.js';
import { PaginationQuery } from '../../common/pagination/pagination.js';
import { type AuthContext, CurrentAuth } from '../authentication/session-auth.js';
import { AccountsService } from './accounts.service.js';
import { AccountEnvelope, AccountListEnvelope } from './dto/account.response.js';
import { AccountBalanceEnvelope, AccountBalanceQuery } from './dto/balance.response.js';
import { CreateAccountRequest } from './dto/create-account.request.js';
import { LedgerEntryListEnvelope } from './dto/ledger-entry.response.js';
import { UpdateAccountRequest } from './dto/update-account.request.js';

/** HTTP concerns saja; aturan bisnis berada di `AccountsService` (IB-20). */
@ApiTags('Accounts')
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('VALIDATION_ERROR', 'UNAUTHENTICATED', 'RATE_LIMITED')
  @ApiOkResponse({ type: AccountListEnvelope, description: 'Rekening aktif milik pengguna' })
  list(@CurrentAuth() auth: AuthContext, @Query() query: PaginationQuery) {
    return this.accounts.list(auth.userId, query);
  }

  @Post()
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiHeader({ name: IDEMPOTENCY_KEY_HEADER, required: true })
  @ApiProblemResponses(
    'VALIDATION_ERROR',
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'IDEMPOTENCY_KEY_REUSED',
    'RATE_LIMITED',
  )
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: AccountEnvelope })
  create(
    @CurrentAuth() auth: AuthContext,
    @IdempotencyKey() idempotencyKey: string,
    @Body() body: CreateAccountRequest,
  ) {
    return this.accounts.create(auth.userId, idempotencyKey, body);
  }

  @Get(':id')
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('UNAUTHENTICATED', 'NOT_FOUND', 'RATE_LIMITED')
  @ApiOkResponse({ type: AccountEnvelope })
  get(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.accounts.get(auth.userId, requireUuid(id));
  }

  @Patch(':id')
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses(
    'VALIDATION_ERROR',
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'NOT_FOUND',
    'RATE_LIMITED',
  )
  @ApiOkResponse({ type: AccountEnvelope })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() body: UpdateAccountRequest,
  ) {
    return this.accounts.update(auth.userId, requireUuid(id), body);
  }

  @Delete(':id')
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses(
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'NOT_FOUND',
    'ACCOUNT_BALANCE_NOT_ZERO',
    'RATE_LIMITED',
  )
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Soft delete; hanya bila saldo nol (DEC-032)' })
  async softDelete(@CurrentAuth() auth: AuthContext, @Param('id') id: string): Promise<void> {
    await this.accounts.softDelete(auth.userId, requireUuid(id));
  }

  @Get(':id/ledger-entries')
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('VALIDATION_ERROR', 'UNAUTHENTICATED', 'NOT_FOUND', 'RATE_LIMITED')
  @ApiOkResponse({ type: LedgerEntryListEnvelope })
  listLedgerEntries(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Query() query: PaginationQuery,
  ) {
    return this.accounts.listLedgerEntries(auth.userId, requireUuid(id), query);
  }

  @Get(':id/balance')
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('VALIDATION_ERROR', 'UNAUTHENTICATED', 'NOT_FOUND', 'RATE_LIMITED')
  @ApiOkResponse({ type: AccountBalanceEnvelope })
  balance(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Query() query: AccountBalanceQuery,
  ) {
    return this.accounts.balance(auth.userId, requireUuid(id), query.asOf);
  }
}

/** ID yang bukan UUID tidak mungkin ada; dijawab sama seperti rekening yang tidak ditemukan. */
function requireUuid(id: string): string {
  if (!isUUID(id)) {
    throw new ApiException('NOT_FOUND', 'Account not found');
  }
  return id;
}
