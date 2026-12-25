import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/current-user', () => ({
  getCurrentUser: () =>
    Promise.resolve({
      id: '0190a000-0000-7000-8000-000000000001',
      email: 'budi@example.com',
      displayName: 'Budi',
      isEmailVerified: true,
      timezone: 'Asia/Jakarta',
      createdAt: '2026-12-25T00:00:00.000Z',
    }),
}));

const { default: HomePage } = await import('./page');

describe('Beranda', () => {
  it('menyapa pengguna dengan nama dari session', async () => {
    render(await HomePage());
    expect(screen.getByRole('heading', { level: 1, name: 'Halo, Budi' })).toBeDefined();
  });
});
