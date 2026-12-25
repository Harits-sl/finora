import { isIP } from 'node:net';

export const APP_CONFIG = Symbol('APP_CONFIG');

export type NodeEnv = 'development' | 'test' | 'production';

export interface AppConfig {
  readonly nodeEnv: NodeEnv;
  readonly port: number;
  readonly databaseUrl: string;
  /** Origin frontend yang sah, misalnya `https://app.example.com` (IB-08). */
  readonly webOrigin: string;
  /** Kunci HMAC token CSRF (IB-07). */
  readonly csrfSecret: string;
  /** Nilai Express `trust proxy`; `false` bila tidak ada reverse proxy (IB-15). */
  readonly trustProxy: false | number | string[];
  /** Pengiriman email lewat SMTP (DEC-034). */
  readonly smtp: SmtpConfig;
  /** Pengirim email, misalnya `FINORA <no-reply@example.com>`. */
  readonly emailFrom: string;
}

export interface SmtpConfig {
  readonly host: string;
  readonly port: number;
  /** `true` = TLS langsung (biasanya port 465); `false` = STARTTLS bila server mendukung. */
  readonly secure: boolean;
  /** Kosong bila server tidak memerlukan autentikasi (misalnya Mailpit). */
  readonly auth?: { readonly user: string; readonly password: string };
}

export class InvalidConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid configuration:\n- ${problems.join('\n- ')}`);
    this.name = 'InvalidConfigError';
  }
}

const NODE_ENVS: readonly NodeEnv[] = ['development', 'test', 'production'];
const MIN_CSRF_SECRET_LENGTH = 32;
const TRUST_PROXY_KEYWORDS = new Set(['loopback', 'linklocal', 'uniquelocal']);

/**
 * Membaca dan memvalidasi environment variable `apps/api` (DEC-047 IB-29, IB-30).
 * Seluruh kesalahan dilaporkan sekaligus; aplikasi tidak boleh start dengan konfigurasi tidak valid.
 */
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const problems: string[] = [];
  const read = (name: string): string | undefined => {
    const value = env[name]?.trim();
    return value === undefined || value === '' ? undefined : value;
  };
  const required = (name: string): string => {
    const value = read(name);
    if (value === undefined) {
      problems.push(`${name} is required`);
      return '';
    }
    return value;
  };

  // NODE_ENV wajib: tanpa default, agar produksi tidak pernah berjalan sebagai development.
  const nodeEnv = required('NODE_ENV');
  if (nodeEnv && !NODE_ENVS.includes(nodeEnv as NodeEnv)) {
    problems.push(`NODE_ENV must be one of ${NODE_ENVS.join(', ')}`);
  }

  const port = parsePort('PORT', read('PORT') ?? '4000', problems);

  const databaseUrl = required('DATABASE_URL');
  if (databaseUrl && !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    problems.push('DATABASE_URL must be a postgresql:// URL');
  }

  const webOrigin = required('WEB_ORIGIN');
  if (webOrigin && !isOrigin(webOrigin)) {
    problems.push('WEB_ORIGIN must be an origin such as https://app.example.com (no path)');
  }

  const csrfSecret = required('CSRF_SECRET');
  if (csrfSecret && csrfSecret.length < MIN_CSRF_SECRET_LENGTH) {
    problems.push(`CSRF_SECRET must be at least ${MIN_CSRF_SECRET_LENGTH} characters`);
  }

  const trustProxy = parseTrustProxy(read('TRUST_PROXY'), problems);
  const smtp = parseSmtp(read, required, problems);

  const emailFrom = required('EMAIL_FROM');
  if (emailFrom && !/^[^<>@\s]+@[^<>@\s]+$|^[^<>]*<[^<>@\s]+@[^<>@\s]+>$/.test(emailFrom)) {
    problems.push('EMAIL_FROM must be an address or "Name <address>"');
  }

  if (problems.length > 0) {
    throw new InvalidConfigError(problems);
  }
  return {
    nodeEnv: nodeEnv as NodeEnv,
    port,
    databaseUrl,
    webOrigin,
    csrfSecret,
    trustProxy,
    smtp,
    emailFrom,
  };
}

function parsePort(name: string, value: string, problems: string[]): number {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    problems.push(`${name} must be an integer between 1 and 65535`);
  }
  return port;
}

function parseSmtp(
  read: (name: string) => string | undefined,
  required: (name: string) => string,
  problems: string[],
): SmtpConfig {
  const host = required('SMTP_HOST');
  const portText = required('SMTP_PORT');
  const port = portText ? parsePort('SMTP_PORT', portText, problems) : 0;

  const secureText = read('SMTP_SECURE') ?? 'false';
  if (secureText !== 'true' && secureText !== 'false') {
    problems.push('SMTP_SECURE must be true or false');
  }

  const user = read('SMTP_USER');
  const password = read('SMTP_PASSWORD');
  if ((user === undefined) !== (password === undefined)) {
    problems.push('SMTP_USER and SMTP_PASSWORD must be set together');
  }
  return {
    host,
    port,
    secure: secureText === 'true',
    ...(user !== undefined && password !== undefined ? { auth: { user, password } } : {}),
  };
}

function isOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
  } catch {
    return false;
  }
}

/**
 * TRUST_PROXY hanya boleh menunjuk reverse proxy tertentu (IB-15): jumlah hop, atau daftar
 * IP/CIDR/kata kunci Express (`loopback`, `linklocal`, `uniquelocal`) dipisah koma.
 * Nilai `true` (mempercayai semua proxy) ditolak karena membuat IP klien dapat dipalsukan.
 */
function parseTrustProxy(value: string | undefined, problems: string[]): AppConfig['trustProxy'] {
  if (value === undefined) {
    return false;
  }
  if (/^\d+$/.test(value) && Number(value) >= 1) {
    return Number(value);
  }
  const entries = value.split(',').map((entry) => entry.trim());
  const valid = entries.every((entry) => {
    if (TRUST_PROXY_KEYWORDS.has(entry)) {
      return true;
    }
    const [address, prefix, ...rest] = entry.split('/');
    if (rest.length > 0 || address === undefined || isIP(address) === 0) {
      return false;
    }
    return prefix === undefined || /^\d{1,3}$/.test(prefix);
  });
  if (!valid) {
    problems.push(
      'TRUST_PROXY must be a hop count or a comma-separated list of IP, CIDR, loopback, linklocal, or uniquelocal',
    );
    return false;
  }
  return entries;
}
