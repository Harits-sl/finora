import type { AuthenticationModuleOptions } from '@nestjs/authentication';
import type { AppConfig } from '../../common/config/app-config.js';
import {
  EMAIL_VERIFICATION_TOKEN_TTL_HOURS,
  PASSWORD_RESET_TOKEN_TTL_HOURS,
  SESSION_ABSOLUTE_TIMEOUT_HOURS,
  SESSION_ACTIVITY_INTERVAL_MS,
  SESSION_IDLE_TIMEOUT_HOURS,
} from './auth-token.js';
import { sessionCookieName } from './session-cookie.js';

const HOUR_MS = 60 * 60 * 1000;

/** Konfigurasi `@nestjs/authentication` sesuai keputusan FINORA (DEC-009, IB-02–04, IB-12). */
export function authenticationOptions(config: AppConfig): AuthenticationModuleOptions {
  return {
    session: {
      cookieName: sessionCookieName(config),
      cookie: { secure: config.nodeEnv === 'production' },
      absoluteTtl: SESSION_ABSOLUTE_TIMEOUT_HOURS * HOUR_MS,
      idleTtl: SESSION_IDLE_TIMEOUT_HOURS * HOUR_MS,
      touchInterval: SESSION_ACTIVITY_INTERVAL_MS,
      trustedOrigins: [config.webOrigin],
    },
    passwordReset: {
      url: `${config.webOrigin}/reset-password`,
      ttl: PASSWORD_RESET_TOKEN_TTL_HOURS * HOUR_MS,
    },
    emailVerification: {
      url: `${config.webOrigin}/verify-email`,
      ttl: EMAIL_VERIFICATION_TOKEN_TTL_HOURS * HOUR_MS,
    },
  };
}
