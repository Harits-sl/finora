// Endpoint Authentication bertipe (docs/05-api/api-endpoints.md, packages/contracts).
import type {
  ChangePasswordRequest,
  ConfirmEmailVerificationRequest,
  DataEnvelope,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest,
  ResendEmailVerificationRequest,
  ResetPasswordRequest,
  SessionResponse,
  UserResponse,
} from '@finora/contracts';
import { apiRequest } from './api';

export const authApi = {
  register: (body: RegisterRequest) => apiRequest<void>('/auth/register', { method: 'POST', body }),

  confirmEmailVerification: (body: ConfirmEmailVerificationRequest) =>
    apiRequest<void>('/auth/email-verification/confirm', { method: 'POST', body }),

  resendEmailVerification: (body: ResendEmailVerificationRequest) =>
    apiRequest<void>('/auth/email-verification/resend', { method: 'POST', body }),

  login: async (body: LoginRequest) =>
    (await apiRequest<DataEnvelope<UserResponse>>('/auth/login', { method: 'POST', body })).data,

  logout: () => apiRequest<void>('/auth/logout', { method: 'POST' }),

  forgotPassword: (body: ForgotPasswordRequest) =>
    apiRequest<void>('/auth/password/forgot', { method: 'POST', body }),

  resetPassword: (body: ResetPasswordRequest) =>
    apiRequest<void>('/auth/password/reset', { method: 'POST', body }),

  changePassword: (body: ChangePasswordRequest) =>
    apiRequest<void>('/auth/password/change', { method: 'POST', body }),

  me: async () => (await apiRequest<DataEnvelope<UserResponse>>('/auth/me')).data,

  listSessions: async () =>
    (await apiRequest<DataEnvelope<SessionResponse[]>>('/auth/sessions')).data,

  revokeSession: (id: string) =>
    apiRequest<void>(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
