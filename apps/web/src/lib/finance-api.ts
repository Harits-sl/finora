// Endpoint Accounts dan Categories (docs/05-api/api-endpoints.md). Tipe dari packages/contracts.
import type {
  AccountListResponse,
  AccountResponse,
  CategoryResponse,
  CreateAccountRequest,
  CreateCategoryRequest,
  CreateTransactionRequest,
  CreateTransferRequest,
  ReversalSummary,
  TransactionResponse,
  TransferResponse,
  UpdateTransactionRequest,
  DataEnvelope,
  LedgerEntryResponse,
  PaginatedEnvelope,
  UpdateAccountRequest,
  UpdateCategoryRequest,
} from '@finora/contracts';
import { apiRequest } from './api';

const data = <T>(envelope: DataEnvelope<T>): T => envelope.data;

export const accountsApi = {
  list: (page: number) => apiRequest<AccountListResponse>(`/accounts?page=${page}`),
  /** Seluruh rekening aktif, untuk pilihan pada form dan filter. */
  listAll: async (): Promise<AccountResponse[]> => {
    const all: AccountResponse[] = [];
    let page = 1;
    let totalPages: number;
    do {
      const result = await apiRequest<AccountListResponse>(`/accounts?page=${page}&pageSize=100`);
      all.push(...result.data);
      totalPages = result.meta.totalPages;
      page += 1;
    } while (page <= totalPages);
    return all;
  },
  get: (id: string) => apiRequest<DataEnvelope<AccountResponse>>(`/accounts/${id}`).then(data),
  ledgerEntries: (id: string, page: number) =>
    apiRequest<PaginatedEnvelope<LedgerEntryResponse>>(
      `/accounts/${id}/ledger-entries?page=${page}`,
    ),
  create: (body: CreateAccountRequest, idempotencyKey: string) =>
    apiRequest<void>('/accounts', { method: 'POST', body, idempotencyKey }),
  update: (id: string, body: UpdateAccountRequest) =>
    apiRequest<void>(`/accounts/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => apiRequest<void>(`/accounts/${id}`, { method: 'DELETE' }),
};

export const categoriesApi = {
  /** Termasuk yang tersembunyi, agar dapat ditampilkan kembali. */
  list: () =>
    apiRequest<DataEnvelope<CategoryResponse[]>>('/categories?includeHidden=true').then(data),
  create: (body: CreateCategoryRequest) =>
    apiRequest<void>('/categories', { method: 'POST', body }),
  update: (id: string, body: UpdateCategoryRequest) =>
    apiRequest<void>(`/categories/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => apiRequest<void>(`/categories/${id}`, { method: 'DELETE' }),
  hide: (id: string) => apiRequest<void>(`/categories/${id}/hidden`, { method: 'PUT' }),
  unhide: (id: string) => apiRequest<void>(`/categories/${id}/hidden`, { method: 'DELETE' }),
};

export interface TransactionFilters {
  dateFrom?: string;
  dateTo?: string;
  type?: string;
  accountId?: string;
  categoryId?: string;
  search?: string;
}

function query(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  return search.toString();
}

export const transactionsApi = {
  list: (page: number, filters: TransactionFilters) =>
    apiRequest<PaginatedEnvelope<TransactionResponse>>(
      `/transactions?${query({ ...filters, page })}`,
    ),
  get: (id: string) =>
    apiRequest<DataEnvelope<TransactionResponse>>(`/transactions/${id}`).then(data),
  create: (body: CreateTransactionRequest, idempotencyKey: string) =>
    apiRequest<DataEnvelope<TransactionResponse>>('/transactions', {
      method: 'POST',
      body,
      idempotencyKey,
    }).then(data),
  update: (id: string, body: UpdateTransactionRequest) =>
    apiRequest<void>(`/transactions/${id}`, { method: 'PATCH', body }),
  reverse: (id: string, reason: string) =>
    apiRequest<DataEnvelope<ReversalSummary>>(`/transactions/${id}/reversal`, {
      method: 'POST',
      body: { reason },
    }).then(data),
};

export const transfersApi = {
  list: (page: number) =>
    apiRequest<PaginatedEnvelope<TransferResponse>>(`/transfers?page=${page}`),
  get: (id: string) => apiRequest<DataEnvelope<TransferResponse>>(`/transfers/${id}`).then(data),
  create: (body: CreateTransferRequest, idempotencyKey: string) =>
    apiRequest<DataEnvelope<TransferResponse>>('/transfers', {
      method: 'POST',
      body,
      idempotencyKey,
    }).then(data),
  reverse: (id: string, reason: string) =>
    apiRequest<DataEnvelope<ReversalSummary>>(`/transfers/${id}/reversal`, {
      method: 'POST',
      body: { reason },
    }).then(data),
};
