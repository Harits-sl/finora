// Endpoint Accounts dan Categories (docs/05-api/api-endpoints.md). Tipe dari packages/contracts.
import type {
  AccountListResponse,
  AccountResponse,
  CategoryResponse,
  CreateAccountRequest,
  CreateCategoryRequest,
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
