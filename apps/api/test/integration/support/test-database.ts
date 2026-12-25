// Koneksi database integration test (DEC-036: database `finora_test`).
// Default mengikuti docker-compose.yml; CI dan mesin lain dapat menimpa lewat TEST_DATABASE_URL.
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://finora:finora@localhost:5432/finora_test';

// Pengaman: global setup menghapus seluruh isi schema, jadi hanya boleh menyentuh database test.
export function assertTestDatabase(url: string): void {
  const databaseName = new URL(url).pathname.replace(/^\//, '');
  if (!databaseName.endsWith('_test')) {
    throw new Error(`Refusing to reset non-test database "${databaseName}"`);
  }
}
