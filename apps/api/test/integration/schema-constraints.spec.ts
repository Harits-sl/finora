import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SqlTestClient } from './support/sql.js';

// Menguji constraint database sesuai docs/04-database/schema-constraint-catalog.md (DEC-046).
// Setiap penolakan diperiksa sampai nama constraint (atau SQLSTATE untuk trigger).

const db = new SqlTestClient();

beforeAll(() => db.connect());
afterAll(() => db.end());
beforeEach(() => db.begin());
afterEach(() => db.rollback());

describe('primary key', () => {
  it('dibuat oleh uuidv7() PostgreSQL 18 (DEC-031)', async () => {
    const userId = await db.createUser();
    const row = await db.one<{ version: number }>(
      'SELECT uuid_extract_version($1::uuid) AS version',
      [userId],
    );
    expect(row.version).toBe(7);
  });
});

describe('users', () => {
  it('menolak email yang belum dinormalisasi (P-06)', async () => {
    await db.expectRejected(
      `INSERT INTO users (email, display_name, password_hash, updated_at) VALUES ('Budi@Example.test', 'Budi', 'h', now())`,
      [],
      { constraint: 'users_email_normalized_check' },
    );
  });

  it('menolak email duplikat (P-06)', async () => {
    await db.createUser({ email: 'sama@example.test' });
    await db.expectRejected(
      `INSERT INTO users (email, display_name, password_hash, updated_at) VALUES ('sama@example.test', 'Lain', 'h', now())`,
      [],
      { constraint: 'users_email_key' },
    );
  });

  it('menolak display name kosong (P-03)', async () => {
    await db.expectRejected(
      `INSERT INTO users (email, display_name, password_hash, updated_at) VALUES ('a@example.test', '   ', 'h', now())`,
      [],
      { constraint: 'users_display_name_not_blank_check' },
    );
  });

  it('memakai Asia/Jakarta sebagai default dan menolak zona di luar daftar (DEC-037)', async () => {
    const userId = await db.createUser();
    const row = await db.one<{ timezone: string }>('SELECT timezone FROM users WHERE id = $1', [
      userId,
    ]);
    expect(row.timezone).toBe('Asia/Jakarta');
    await db.createUser({ timezone: 'Asia/Jayapura' });
    await db.expectRejected(
      `INSERT INTO users (email, display_name, password_hash, updated_at, timezone) VALUES ('tz@example.test', 'T', 'h', now(), 'Asia/Singapore')`,
      [],
      { constraint: 'users_timezone_check' },
    );
  });

  it('tidak dapat dihapus selama masih direferensikan (ON DELETE RESTRICT, P-01)', async () => {
    const userId = await db.createUser();
    await db.createAccount(userId);
    await db.expectRejected('DELETE FROM users WHERE id = $1', [userId], {
      constraint: 'accounts_user_id_fkey',
    });
  });
});

describe('sessions', () => {
  it('menolak idle_expires_at melewati absolute_expires_at (P-07)', async () => {
    const userId = await db.createUser();
    await db.expectRejected(
      `INSERT INTO sessions (user_id, token_hash, last_activity_at, idle_expires_at, absolute_expires_at)
       VALUES ($1, 'hash-1', now(), now() + interval '31 days', now() + interval '30 days')`,
      [userId],
      { constraint: 'sessions_idle_within_absolute_check' },
    );
  });
});

describe('accounts', () => {
  it('memakai IDR sebagai default currency dan menolak format selain tiga huruf kapital (P-02)', async () => {
    const userId = await db.createUser();
    const row = await db.one<{ currency_code: string }>(
      `INSERT INTO accounts (user_id, name, type, updated_at) VALUES ($1, 'Bank', 'BANK', now()) RETURNING currency_code`,
      [userId],
    );
    expect(row.currency_code).toBe('IDR');
    await db.expectRejected(
      `INSERT INTO accounts (user_id, name, type, currency_code, updated_at) VALUES ($1, 'Bank', 'BANK', 'idr', now())`,
      [userId],
      { constraint: 'accounts_currency_code_format_check' },
    );
  });

  it('menolak saldo negatif (DEC-011)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId, { balance: '100' });
    await db.expectRejected('UPDATE accounts SET balance = -0.0001 WHERE id = $1', [accountId], {
      constraint: 'accounts_balance_non_negative_check',
    });
  });

  it('hanya mengizinkan soft delete bila saldo nol (P-08)', async () => {
    const userId = await db.createUser();
    const funded = await db.createAccount(userId, { balance: '100' });
    await db.expectRejected('UPDATE accounts SET deleted_at = now() WHERE id = $1', [funded], {
      constraint: 'accounts_deleted_requires_zero_balance_check',
    });
    const empty = await db.createAccount(userId);
    await db.query('UPDATE accounts SET deleted_at = now() WHERE id = $1', [empty]);
  });

  it('menolak nama kosong (P-03)', async () => {
    const userId = await db.createUser();
    await db.expectRejected(
      `INSERT INTO accounts (user_id, name, type, updated_at) VALUES ($1, '', 'CASH', now())`,
      [userId],
      { constraint: 'accounts_name_not_blank_check' },
    );
  });

  it('menolak perubahan currency selama rekening direferensikan (ON UPDATE NO ACTION, DEC-045)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    await db.createTransaction(userId, accountId);
    await db.expectRejected(
      "UPDATE accounts SET currency_code = 'USD' WHERE id = $1",
      [accountId],
      {
        constraint: 'transactions_account_id_user_id_currency_code_fkey',
      },
    );
  });
});

describe('categories', () => {
  it('mewajibkan system_key untuk system category dan melarangnya untuk kategori pengguna (P-10)', async () => {
    const userId = await db.createUser();
    await db.expectRejected(
      `INSERT INTO categories (name, type, updated_at) VALUES ('Tanpa Key', 'EXPENSE', now())`,
      [],
      { constraint: 'categories_system_key_iff_system_check' },
    );
    await db.expectRejected(
      `INSERT INTO categories (user_id, name, type, system_key, updated_at) VALUES ($1, 'Punya Key', 'EXPENSE', 'X', now())`,
      [userId],
      { constraint: 'categories_system_key_iff_system_check' },
    );
  });

  it('melarang soft delete system category (DEC-040)', async () => {
    await db.expectRejected(
      "UPDATE categories SET deleted_at = now() WHERE system_key = 'FOOD_AND_DRINK'",
      [],
      { constraint: 'categories_system_not_deleted_check' },
    );
  });

  it('menolak nama kosong (P-03)', async () => {
    const userId = await db.createUser();
    await db.expectRejected(
      `INSERT INTO categories (user_id, name, type, updated_at) VALUES ($1, ' ', 'EXPENSE', now())`,
      [userId],
      { constraint: 'categories_name_not_blank_check' },
    );
  });

  it('menjaga nama kategori pengguna unik tanpa membedakan huruf, hanya di antara yang aktif (P-11)', async () => {
    const userId = await db.createUser();
    const first = await db.one<{ id: string }>(
      `INSERT INTO categories (user_id, name, type, updated_at) VALUES ($1, 'Kopi', 'EXPENSE', now()) RETURNING id`,
      [userId],
    );
    await db.expectRejected(
      `INSERT INTO categories (user_id, name, type, updated_at) VALUES ($1, 'KOPI', 'EXPENSE', now())`,
      [userId],
      { constraint: 'categories_user_type_name_unique' },
    );
    // Nama sama dengan type berbeda, atau milik pengguna lain, diizinkan.
    await db.query(
      `INSERT INTO categories (user_id, name, type, updated_at) VALUES ($1, 'Kopi', 'INCOME', now())`,
      [userId],
    );
    const otherUser = await db.createUser();
    await db.query(
      `INSERT INTO categories (user_id, name, type, updated_at) VALUES ($1, 'Kopi', 'EXPENSE', now())`,
      [otherUser],
    );
    // Setelah soft delete, nama boleh dipakai lagi.
    await db.query('UPDATE categories SET deleted_at = now() WHERE id = $1', [first.id]);
    await db.query(
      `INSERT INTO categories (user_id, name, type, updated_at) VALUES ($1, 'kopi', 'EXPENSE', now())`,
      [userId],
    );
  });

  it('menjaga nama system category unik per type (P-11)', async () => {
    await db.expectRejected(
      `INSERT INTO categories (name, type, system_key, updated_at) VALUES ('LAINNYA', 'INCOME', 'OTHER_INCOME_2', now())`,
      [],
      { constraint: 'categories_system_type_name_unique' },
    );
  });
});

describe('transactions', () => {
  it('menolak nominal nol (DEC-010)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    const categoryId = await db.systemCategoryId('FOOD_AND_DRINK');
    await db.expectRejected(
      `INSERT INTO transactions (user_id, account_id, category_id, type, amount, currency_code, occurred_at, updated_at)
       VALUES ($1, $2, $3, 'EXPENSE', 0, 'IDR', now(), now())`,
      [userId, accountId, categoryId],
      { constraint: 'transactions_amount_positive_check' },
    );
  });

  it('menolak rekening milik pengguna lain (DEC-045)', async () => {
    const owner = await db.createUser();
    const intruder = await db.createUser();
    const accountId = await db.createAccount(owner);
    const categoryId = await db.systemCategoryId('FOOD_AND_DRINK');
    await db.expectRejected(
      `INSERT INTO transactions (user_id, account_id, category_id, type, amount, currency_code, occurred_at, updated_at)
       VALUES ($1, $2, $3, 'EXPENSE', 1000, 'IDR', now(), now())`,
      [intruder, accountId, categoryId],
      { constraint: 'transactions_account_id_user_id_currency_code_fkey' },
    );
  });

  it('menolak currency yang berbeda dengan rekening (DEC-045)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    const categoryId = await db.systemCategoryId('FOOD_AND_DRINK');
    await db.expectRejected(
      `INSERT INTO transactions (user_id, account_id, category_id, type, amount, currency_code, occurred_at, updated_at)
       VALUES ($1, $2, $3, 'EXPENSE', 1000, 'USD', now(), now())`,
      [userId, accountId, categoryId],
      { constraint: 'transactions_account_id_user_id_currency_code_fkey' },
    );
  });

  it('menolak kategori dengan type berbeda (P-09)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    const incomeCategoryId = await db.systemCategoryId('SALARY');
    await db.expectRejected(
      `INSERT INTO transactions (user_id, account_id, category_id, type, amount, currency_code, occurred_at, updated_at)
       VALUES ($1, $2, $3, 'EXPENSE', 1000, 'IDR', now(), now())`,
      [userId, accountId, incomeCategoryId],
      { constraint: 'transactions_category_id_type_fkey' },
    );
  });
});

describe('transfers', () => {
  it('menolak rekening asal dan tujuan yang sama (DEC-010)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    await db.expectRejected(
      `INSERT INTO transfers (user_id, from_account_id, to_account_id, amount, currency_code, occurred_at)
       VALUES ($1, $2, $2, 1000, 'IDR', now())`,
      [userId, accountId],
      { constraint: 'transfers_distinct_accounts_check' },
    );
  });

  it('menolak rekening tujuan milik pengguna lain (DEC-045)', async () => {
    const owner = await db.createUser();
    const other = await db.createUser();
    const from = await db.createAccount(owner);
    const foreign = await db.createAccount(other);
    await db.expectRejected(
      `INSERT INTO transfers (user_id, from_account_id, to_account_id, amount, currency_code, occurred_at)
       VALUES ($1, $2, $3, 1000, 'IDR', now())`,
      [owner, from, foreign],
      { constraint: 'transfers_to_account_id_user_id_currency_code_fkey' },
    );
  });
});

describe('reversals', () => {
  it('mewajibkan tepat satu sumber (DEC-043)', async () => {
    const userId = await db.createUser();
    const a = await db.createAccount(userId);
    const b = await db.createAccount(userId);
    const transactionId = await db.createTransaction(userId, a);
    const transferId = await db.createTransfer(userId, a, b);
    await db.expectRejected(
      `INSERT INTO reversals (user_id, reason) VALUES ($1, 'salah input')`,
      [userId],
      { constraint: 'reversals_single_source_check' },
    );
    await db.expectRejected(
      `INSERT INTO reversals (user_id, transaction_id, transfer_id, reason) VALUES ($1, $2, $3, 'salah input')`,
      [userId, transactionId, transferId],
      { constraint: 'reversals_single_source_check' },
    );
  });

  it('mencegah reversal ganda untuk transaksi yang sama (DEC-012)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    const transactionId = await db.createTransaction(userId, accountId);
    await db.query(
      `INSERT INTO reversals (user_id, transaction_id, reason) VALUES ($1, $2, 'salah input')`,
      [userId, transactionId],
    );
    await db.expectRejected(
      `INSERT INTO reversals (user_id, transaction_id, reason) VALUES ($1, $2, 'lagi')`,
      [userId, transactionId],
      { constraint: 'reversals_transaction_id_key' },
    );
  });

  it('menolak reversal atas transaksi pengguna lain (DEC-045)', async () => {
    const owner = await db.createUser();
    const intruder = await db.createUser();
    const accountId = await db.createAccount(owner);
    const transactionId = await db.createTransaction(owner, accountId);
    await db.expectRejected(
      `INSERT INTO reversals (user_id, transaction_id, reason) VALUES ($1, $2, 'bukan milik saya')`,
      [intruder, transactionId],
      { constraint: 'reversals_transaction_id_user_id_fkey' },
    );
  });

  it('mewajibkan alasan tidak kosong (P-03)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    const transactionId = await db.createTransaction(userId, accountId);
    await db.expectRejected(
      `INSERT INTO reversals (user_id, transaction_id, reason) VALUES ($1, $2, '  ')`,
      [userId, transactionId],
      { constraint: 'reversals_reason_not_blank_check' },
    );
  });
});

describe('ledger_entries', () => {
  const insertEntry = `INSERT INTO ledger_entries
    (user_id, account_id, entry_type, source_type, direction, amount, currency_code, transaction_id, transfer_id, reversal_id, effective_at)
    VALUES ($1, $2, $3, $4, $5, $6, 'IDR', $7, $8, $9, now()) RETURNING id`;

  it('menolak kombinasi entry_type/source_type/direction yang tidak valid (DEC-043)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    const transactionId = await db.createTransaction(userId, accountId, { type: 'INCOME' });
    await db.expectRejected(
      insertEntry,
      [userId, accountId, 'INCOME', 'TRANSACTION', 'DEBIT', 1000, transactionId, null, null],
      { constraint: 'ledger_entries_type_source_check' },
    );
    await db.expectRejected(
      insertEntry,
      [
        userId,
        accountId,
        'OPENING_BALANCE',
        'ACCOUNT_OPENING',
        'CREDIT',
        1000,
        transactionId,
        null,
        null,
      ],
      { constraint: 'ledger_entries_type_source_check' },
    );
  });

  it('menolak nominal nol (DEC-010)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    await db.expectRejected(
      insertEntry,
      [userId, accountId, 'OPENING_BALANCE', 'ACCOUNT_OPENING', 'CREDIT', 0, null, null, null],
      { constraint: 'ledger_entries_amount_positive_check' },
    );
  });

  it('mengizinkan paling banyak satu opening balance per rekening (P-14)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    const opening = [userId, accountId, 'OPENING_BALANCE', 'ACCOUNT_OPENING', 'CREDIT', 1000];
    await db.query(insertEntry, [...opening, null, null, null]);
    await db.expectRejected(insertEntry, [...opening, null, null, null], {
      constraint: 'ledger_entries_opening_balance_unique',
    });
  });

  it('mengizinkan satu entry per transaksi dan satu per arah per transfer (P-14)', async () => {
    const userId = await db.createUser();
    const a = await db.createAccount(userId);
    const b = await db.createAccount(userId);
    const transactionId = await db.createTransaction(userId, a, { type: 'INCOME' });
    const income = [userId, a, 'INCOME', 'TRANSACTION', 'CREDIT', 1000, transactionId, null, null];
    await db.query(insertEntry, income);
    await db.expectRejected(insertEntry, income, {
      constraint: 'ledger_entries_transaction_id_key',
    });

    const transferId = await db.createTransfer(userId, a, b);
    await db.query(insertEntry, [
      userId,
      a,
      'TRANSFER_OUT',
      'TRANSFER',
      'DEBIT',
      1000,
      null,
      transferId,
      null,
    ]);
    await db.query(insertEntry, [
      userId,
      b,
      'TRANSFER_IN',
      'TRANSFER',
      'CREDIT',
      1000,
      null,
      transferId,
      null,
    ]);
    await db.expectRejected(
      insertEntry,
      [userId, b, 'TRANSFER_OUT', 'TRANSFER', 'DEBIT', 1000, null, transferId, null],
      { constraint: 'ledger_entries_transfer_id_direction_key' },
    );
  });

  it('menolak entry yang merujuk transaksi pengguna lain (DEC-045)', async () => {
    const owner = await db.createUser();
    const intruder = await db.createUser();
    const ownerAccount = await db.createAccount(owner);
    const intruderAccount = await db.createAccount(intruder);
    const transactionId = await db.createTransaction(owner, ownerAccount, { type: 'INCOME' });
    await db.expectRejected(
      insertEntry,
      [
        intruder,
        intruderAccount,
        'INCOME',
        'TRANSACTION',
        'CREDIT',
        1000,
        transactionId,
        null,
        null,
      ],
      { constraint: 'ledger_entries_transaction_id_user_id_currency_code_fkey' },
    );
  });

  it('bersifat append-only: UPDATE dan DELETE ditolak trigger (P-15)', async () => {
    const userId = await db.createUser();
    const accountId = await db.createAccount(userId);
    const entry = await db.one<{ id: string }>(insertEntry, [
      userId,
      accountId,
      'OPENING_BALANCE',
      'ACCOUNT_OPENING',
      'CREDIT',
      1000,
      null,
      null,
      null,
    ]);
    // 23001 = restrict_violation, dilempar fungsi ledger_entries_reject_mutation.
    await db.expectRejected('UPDATE ledger_entries SET amount = 1 WHERE id = $1', [entry.id], {
      code: '23001',
    });
    await db.expectRejected('DELETE FROM ledger_entries WHERE id = $1', [entry.id], {
      code: '23001',
    });
  });
});

describe('idempotency_keys', () => {
  it('membatasi panjang key 1–255 karakter (P-16)', async () => {
    const userId = await db.createUser();
    const insert = `INSERT INTO idempotency_keys (user_id, operation, key, request_hash, resource_id, response_status, response_body)
      VALUES ($1, 'CREATE_TRANSFER', $2, 'hash', uuidv7(), 201, '{}')`;
    await db.query(insert, [userId, 'k'.repeat(255)]);
    await db.expectRejected(insert, [userId, 'k'.repeat(256)], {
      constraint: 'idempotency_keys_key_length_check',
    });
    await db.expectRejected(insert, [userId, ''], {
      constraint: 'idempotency_keys_key_length_check',
    });
  });

  it('menolak key yang sama untuk pengguna dan operasi yang sama (DEC-033)', async () => {
    const userId = await db.createUser();
    const insert = `INSERT INTO idempotency_keys (user_id, operation, key, request_hash, resource_id, response_status, response_body)
      VALUES ($1, $2, 'key-1', 'hash', uuidv7(), 201, '{}')`;
    await db.query(insert, [userId, 'CREATE_TRANSFER']);
    await db.query(insert, [userId, 'CREATE_TRANSACTION']);
    await db.expectRejected(insert, [userId, 'CREATE_TRANSFER'], {
      constraint: 'idempotency_keys_user_id_operation_key_key',
    });
  });
});
