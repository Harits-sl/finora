import { afterEach, expect } from 'vitest';
import { AccountsReconciliationService } from '../../../src/modules/accounts/accounts-reconciliation.service.js';
import type { TestApp } from './auth-client.js';

/** Saldo = ledger dan invariant ledger ↔ sumber untuk seluruh data satu pengguna (P-17). */
export async function expectInvariants(testApp: TestApp, userId: string): Promise<void> {
  const reconciliation = testApp.app.get(AccountsReconciliationService);
  expect(await reconciliation.reconcileBalances(testApp.prisma, { userId })).toEqual([]);
  expect(await reconciliation.findInvariantViolations(testApp.prisma, { userId })).toEqual([]);
}

/**
 * Menjalankan invariant query setelah setiap skenario (DEC-046 P-17) untuk pengguna yang didaftarkan
 * lewat fungsi yang dikembalikan. Cakupan per pengguna agar data spec lain tidak ikut diperiksa.
 */
export function checkInvariantsAfterEach(testApp: () => TestApp): (userId: string) => void {
  const users = new Set<string>();
  afterEach(async () => {
    const pending = [...users];
    users.clear();
    for (const userId of pending) {
      await expectInvariants(testApp(), userId);
    }
  });
  return (userId) => void users.add(userId);
}
