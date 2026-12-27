import { describe, expect, it } from 'vitest';
import { fromLocalInput, toLocalInput } from './datetime';

describe('datetime-local di zona pengguna', () => {
  it.each([
    ['Asia/Jakarta', '2026-12-27T00:30', '2026-12-26T17:30:00.000Z'],
    ['Asia/Jayapura', '2026-12-27T09:00', '2026-12-27T00:00:00.000Z'],
    ['UTC', '2026-12-27T09:00', '2026-12-27T09:00:00.000Z'],
    // Setelah pergantian DST.
    ['America/New_York', '2026-03-08T12:00', '2026-03-08T16:00:00.000Z'],
  ])('%s %s', (timeZone, local, iso) => {
    expect(fromLocalInput(local, timeZone)).toBe(iso);
    expect(toLocalInput(new Date(iso), timeZone)).toBe(local);
  });
});
