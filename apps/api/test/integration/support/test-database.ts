export { TEST_DATABASE_URL } from '../../support/test-config.js';

// Pengaman: global setup menghapus seluruh isi schema, jadi hanya boleh menyentuh database test.
export function assertTestDatabase(url: string): void {
  const databaseName = new URL(url).pathname.replace(/^\//, '');
  if (!databaseName.endsWith('_test')) {
    throw new Error(`Refusing to reset non-test database "${databaseName}"`);
  }
}
