import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { expect } from 'vitest';
import { TEST_DATABASE_URL } from './test-database.js';

/**
 * Klien SQL untuk test constraint. Setiap test berjalan di dalam satu database transaction
 * yang di-rollback di akhir, sehingga tidak ada data yang tertinggal.
 */
export class SqlTestClient {
  private readonly client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  private savepointCounter = 0;

  async connect(): Promise<void> {
    await this.client.connect();
  }

  async end(): Promise<void> {
    await this.client.end();
  }

  async begin(): Promise<void> {
    await this.client.query('BEGIN');
  }

  async rollback(): Promise<void> {
    await this.client.query('ROLLBACK');
  }

  async query<T extends pg.QueryResultRow = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const result = await this.client.query<T>(text, params);
    return result.rows;
  }

  async one<T extends pg.QueryResultRow = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<T> {
    const rows = await this.query<T>(text, params);
    if (rows.length !== 1 || rows[0] === undefined) {
      throw new Error(`Expected exactly one row, got ${rows.length}`);
    }
    return rows[0];
  }

  /**
   * Menjalankan statement yang harus ditolak database dan memastikan penolaknya adalah
   * constraint yang dimaksud (bukan error lain). Transaction tetap dapat dipakai sesudahnya.
   */
  async expectRejected(
    text: string,
    params: unknown[],
    expected: { constraint: string } | { code: string },
  ): Promise<void> {
    const savepoint = `sp_${++this.savepointCounter}`;
    await this.client.query(`SAVEPOINT ${savepoint}`);
    let error: unknown;
    try {
      await this.client.query(text, params);
    } catch (caught) {
      error = caught;
    }
    await this.client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);

    expect(error, 'statement seharusnya ditolak database').toBeInstanceOf(pg.DatabaseError);
    const dbError = error as pg.DatabaseError;
    if ('constraint' in expected) {
      expect(dbError.constraint).toBe(expected.constraint);
    } else {
      expect(dbError.code).toBe(expected.code);
    }
  }

  // --- Fixture: semuanya ditulis di dalam transaction test ---

  async createUser(overrides: { email?: string; timezone?: string } = {}): Promise<string> {
    const email = overrides.email ?? `user-${randomUUID()}@example.test`;
    const row = await this.one<{ id: string }>(
      `INSERT INTO users (email, display_name, password_hash, updated_at${overrides.timezone ? ', timezone' : ''})
       VALUES ($1, 'Pengguna Test', 'hash', now()${overrides.timezone ? ', $2' : ''}) RETURNING id`,
      overrides.timezone ? [email, overrides.timezone] : [email],
    );
    return row.id;
  }

  async createAccount(
    userId: string,
    options: { currencyCode?: string; balance?: string } = {},
  ): Promise<string> {
    const row = await this.one<{ id: string }>(
      `INSERT INTO accounts (user_id, name, type, currency_code, balance, updated_at)
       VALUES ($1, 'Dompet', 'CASH', $2, $3, now()) RETURNING id`,
      [userId, options.currencyCode ?? 'IDR', options.balance ?? '0'],
    );
    return row.id;
  }

  async systemCategoryId(systemKey: string): Promise<string> {
    const row = await this.one<{ id: string }>(`SELECT id FROM categories WHERE system_key = $1`, [
      systemKey,
    ]);
    return row.id;
  }

  async createTransaction(
    userId: string,
    accountId: string,
    options: { type?: 'INCOME' | 'EXPENSE'; categorySystemKey?: string } = {},
  ): Promise<string> {
    const type = options.type ?? 'EXPENSE';
    const categoryId = await this.systemCategoryId(
      options.categorySystemKey ?? (type === 'EXPENSE' ? 'FOOD_AND_DRINK' : 'SALARY'),
    );
    const row = await this.one<{ id: string }>(
      `INSERT INTO transactions (user_id, account_id, category_id, type, amount, currency_code, occurred_at, updated_at)
       VALUES ($1, $2, $3, $4, 1000, 'IDR', now(), now()) RETURNING id`,
      [userId, accountId, categoryId, type],
    );
    return row.id;
  }

  async createTransfer(
    userId: string,
    fromAccountId: string,
    toAccountId: string,
  ): Promise<string> {
    const row = await this.one<{ id: string }>(
      `INSERT INTO transfers (user_id, from_account_id, to_account_id, amount, currency_code, occurred_at)
       VALUES ($1, $2, $3, 1000, 'IDR', now()) RETURNING id`,
      [userId, fromAccountId, toAccountId],
    );
    return row.id;
  }
}
