import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HomePage from './page';

// Verifikasi DEC-036: Vitest + Testing Library untuk komponen frontend.
describe('HomePage', () => {
  it('menampilkan judul FINORA', () => {
    render(<HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'FINORA' })).toBeDefined();
  });
});
