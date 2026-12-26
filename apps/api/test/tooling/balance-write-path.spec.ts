import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';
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

const ACCOUNT_WRITES = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
]);

function some(node: ts.Node, predicate: (node: ts.Node) => boolean): boolean {
  return predicate(node) || (ts.forEachChild(node, (child) => some(child, predicate)) ?? false);
}

const mentionsBalance = (node: ts.Node) =>
  some(node, (n) => (ts.isIdentifier(n) || ts.isStringLiteral(n)) && n.text === 'balance');

/**
 * Panggilan tulis `account.*` yang menyebut `balance` di dalam `data`, `create`, atau `update`.
 * `select`, `where`, dan pembacaan tidak terkena.
 *
 * Batasan: hanya isi yang ditulis di dalam panggilan itu. Objek yang disusun di tempat lain lalu
 * dikirim sebagai variabel, dan nested write lewat model lain (`user.update` ke `accounts`),
 * tidak terdeteksi.
 */
function writesAccountBalance(source: string): boolean {
  const file = ts.createSourceFile('source.ts', source, ts.ScriptTarget.Latest, true);
  return some(file, (node) => {
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return false;
    const { expression: model, name: method } = node.expression;
    const modelName = ts.isPropertyAccessExpression(model) ? model.name.text : model.getText();
    if (modelName !== 'account' || !ACCOUNT_WRITES.has(method.text)) return false;
    return node.arguments.some((argument) =>
      some(
        argument,
        (n) =>
          ts.isPropertyAssignment(n) &&
          ['data', 'create', 'update'].includes(n.name.getText()) &&
          mentionsBalance(n.initializer),
      ),
    );
  });
}

const WRITE_PATTERNS: { name: string; pattern: Pick<RegExp, 'test'> }[] = [
  {
    name: 'Prisma write pada ledgerEntry',
    pattern:
      /\bledgerEntry\s*\.\s*(create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany)\b/,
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
    expect(writesAccountBalance(content)).toBe(true);
  });

  it.each([
    'account.update({ where: { id }, data: { balance } })',
    'account.create({ data: { name, balance: 0 } })',
    'account.upsert({ where: { id }, create: { name }, update: { balance: x } })',
    'account.createMany({ data: [{ name }, { balance: x }] })',
    'account.update({ where: { id }, data: { user: { connect: { id } }, balance: x } })',
    'account.update({ where: { id }, data: { name: "Tunai :)", balance: 0 } })',
    'account.update({ where: { id }, data: { // 1) saldo baru\n balance } })',
  ])('pemindai menangkap %s', (source) => {
    expect(writesAccountBalance(source)).toBe(true);
  });

  it.each([
    'account.update({ where: { id }, data: { name }, select: { balance: true } })',
    'account.findFirst({ where: { balance: 0 } })',
    'account.updateMany({ where: { balance: 0 }, data: { deletedAt } })',
    'account.update({ where: { id }, data: { name: "balance (" }, select: { balance: true } })',
  ])('pemindai mengabaikan %s', (source) => {
    expect(writesAccountBalance(source)).toBe(false);
  });
});
