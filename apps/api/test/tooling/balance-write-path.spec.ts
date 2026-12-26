import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

// DEC-023 aturan 8: tidak ada kode selain Accounts posting service yang menulis `ledger_entries`
// atau `accounts.balance`, termasuk lewat Prisma client maupun raw SQL. Test ini memindai source
// aplikasi (bukan test) dan gagal bila ada jalur tulis baru.

const SRC = join(import.meta.dirname, '../../src');
const POSTING_SERVICE = join('modules', 'accounts', 'accounts-posting.service.ts');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === 'generated' ? [] : sourceFiles(path);
    }
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

/** Teks dari kurung buka di `open` sampai pasangannya. */
function enclosed(source: string, open: number): string {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if ('({['.includes(source.charAt(i))) depth++;
    else if (')}]'.includes(source.charAt(i)) && --depth === 0) return source.slice(open, i + 1);
  }
  return source.slice(open);
}

/**
 * Panggilan tulis `account.*` yang menyebut `balance` di dalam `data`, `create`, atau `update`,
 * termasuk bentuk array dan objek bersarang. `select`, `where`, dan pembacaan tidak terkena.
 */
function writesAccountBalance(source: string): boolean {
  const calls =
    /\baccount\s*\.\s*(?:create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert)\s*\(/g;
  return [...source.matchAll(calls)].some((call) => {
    const args = enclosed(source, call.index + call[0].length - 1);
    return [...args.matchAll(/\b(?:data|create|update)\s*:\s*(?=[{[])/g)].some((key) =>
      /\bbalance\b/.test(enclosed(args, key.index + key[0].length)),
    );
  });
}

const WRITE_PATTERNS: { name: string; pattern: Pick<RegExp, 'test'> }[] = [
  {
    name: 'Prisma write pada ledgerEntry',
    pattern:
      /\bledgerEntry\s*\.\s*(create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\b/,
  },
  {
    name: 'SQL tulis pada ledger_entries',
    pattern: /\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM|TRUNCATE)\s+"?ledger_entries\b/i,
  },
  {
    name: 'SQL yang mengubah accounts.balance',
    pattern: /\bUPDATE\s+"?accounts\b[^;`]*\bSET\b[^;`]*\bbalance\b/i,
  },
  {
    name: 'Prisma write pada account yang menyebut balance',
    pattern: { test: writesAccountBalance },
  },
];

describe('jalur penulisan saldo dan ledger (DEC-023)', () => {
  const files = sourceFiles(SRC).filter((file) => relative(SRC, file) !== POSTING_SERVICE);

  it('memindai source aplikasi yang tidak kosong', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it.each(WRITE_PATTERNS)('tidak ada $name di luar posting service', ({ pattern }) => {
    const offenders = files
      .filter((file) => pattern.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file).split(sep).join('/'));
    expect(offenders).toEqual([]);
  });

  it('posting service sendiri memang menulis keduanya (pola pemindai valid)', () => {
    const content = readFileSync(join(SRC, POSTING_SERVICE), 'utf8');
    expect(WRITE_PATTERNS[0]?.pattern.test(content)).toBe(true);
    expect(/\baccount\s*\.\s*update\b/.test(content)).toBe(true);
  });

  it.each([
    'account.update({ where: { id }, data: { balance } })',
    'account.create({ data: { name, balance: 0 } })',
    'account.upsert({ where: { id }, create: { name }, update: { balance: x } })',
    'account.createMany({ data: [{ name }, { balance: x }] })',
    'account.update({ where: { id }, data: { user: { connect: { id } }, balance: x } })',
  ])('pemindai menangkap %s', (source) => {
    expect(writesAccountBalance(source)).toBe(true);
  });

  it.each([
    'account.update({ where: { id }, data: { name }, select: { balance: true } })',
    'account.findFirst({ where: { balance: 0 } })',
    'account.updateMany({ where: { balance: 0 }, data: { deletedAt } })',
  ])('pemindai mengabaikan %s', (source) => {
    expect(writesAccountBalance(source)).toBe(false);
  });
});
