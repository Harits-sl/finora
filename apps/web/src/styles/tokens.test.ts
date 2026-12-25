// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Token warna di globals.css harus sama dengan color-palette.md (satu-satunya rujukan nilai
// warna, DEC-020) dan setiap pasangan yang dipakai komponen harus lolos WCAG AA di kedua tema.

const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');
const palette = readFileSync(
  new URL('../../../../docs/02-design/color-palette.md', import.meta.url),
  'utf8',
);

type Theme = Record<string, string>;

function variables(block: string): Theme {
  const result: Theme = {};
  for (const match of block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)) {
    result[match[1]!] = match[2]!.toLowerCase();
  }
  return result;
}

/** Blok `:root { ... }` pertama (light) dan `:root` di dalam media query dark. */
function themes(): { light: Theme; dark: Theme } {
  const lightBlock = /^:root\s*\{([^}]*)\}/m.exec(css)?.[1];
  const darkBlock = /prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/m.exec(css)?.[1];
  if (!lightBlock || !darkBlock) {
    throw new Error('Light or dark token block not found in globals.css');
  }
  const light = variables(lightBlock);
  // Variabel yang tidak ditimpa dark mode mewarisi nilai light.
  return { light, dark: { ...light, ...variables(darkBlock) } };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

/** Nilai `light`/`dark` token dari baris tabel `| \`token\` | \`#hex\` | \`#hex\` | ... |`. */
function documented(token: string): { light: string; dark: string } {
  const row = new RegExp(
    `^\\| \`${token}\`[^|]*\\| \`(#[0-9A-F]{6})\` \\| \`(#[0-9A-F]{6})\``,
    'mi',
  );
  const match = row.exec(palette);
  if (!match) {
    throw new Error(`Token ${token} not found in color-palette.md`);
  }
  return { light: match[1]!.toLowerCase(), dark: match[2]!.toLowerCase() };
}

const { light, dark } = themes();
const WHITE = '#ffffff';

describe('globals.css matches color-palette.md', () => {
  // Token dokumen → variabel CSS.
  it.each([
    ['background', 'background'],
    ['surface', 'card'],
    ['surface', 'popover'],
    ['surface-muted', 'surface-muted'],
    ['surface-muted', 'muted'],
    ['text-primary', 'foreground'],
    ['text-secondary', 'text-secondary'],
    ['text-muted', 'text-muted'],
    ['border', 'border'],
    ['border-input', 'input'],
    ['action', 'primary'],
    ['action-hover', 'action-hover'],
    ['action-active', 'action-active'],
    ['link', 'link'],
    ['focus-ring', 'ring'],
    ['accent', 'brand-accent'],
    ['accent-hover', 'brand-accent-hover'],
    ['accent-foreground', 'brand-accent-foreground'],
  ])('%s → --%s', (token, variable) => {
    expect({ light: light[variable], dark: dark[variable] }).toEqual(documented(token));
  });

  it('keeps the brand colors of DEC-005', () => {
    expect([light.brand, light.primary, light['brand-accent']]).toEqual([
      '#2684ff',
      '#1769d2',
      '#39d98a',
    ]);
  });
});

describe.each([
  ['light', light],
  ['dark', dark],
] as const)('WCAG AA contrast in %s mode', (_name, theme) => {
  const surfaces = ['background', 'card', 'muted'];
  const text = (variable: string, on: string[], minimum = 4.5) =>
    on.map((background) => [variable, background, minimum] as const);

  it.each([
    ...text('foreground', surfaces),
    ...text('muted-foreground', surfaces),
    ...text('text-secondary', surfaces),
    ...text('link', surfaces),
    ...text('destructive', ['background', 'card', 'danger-subtle']),
    ...text('success', ['background', 'card', 'success-subtle']),
    ...text('warning', ['background', 'card', 'warning-subtle']),
    ...text('danger', ['background', 'card', 'danger-subtle']),
    ...text('info', ['background', 'card', 'info-subtle']),
    ...text('primary-foreground', ['primary', 'action-hover', 'action-active']),
    ...text('brand-accent-foreground', ['brand-accent', 'brand-accent-hover']),
    ...text('warning-solid-foreground', ['warning-solid']),
    // Batas komponen dan indikator fokus: 3:1 (WCAG 1.4.11).
    ...text('input', ['background', 'card'], 3),
    ...text('ring', ['background', 'card'], 3),
  ])('--%s on --%s ≥ %s:1', (foreground, background, minimum) => {
    expect(contrast(theme[foreground]!, theme[background]!)).toBeGreaterThanOrEqual(minimum);
  });

  it('keeps text-muted readable on page and card backgrounds', () => {
    expect(contrast(theme['text-muted']!, theme.background!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme['text-muted']!, theme.card!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['success-solid', 'danger-solid', 'danger-solid-hover', 'info-solid'])(
    'white text on --%s ≥ 4.5:1',
    (background) => {
      expect(contrast(WHITE, theme[background]!)).toBeGreaterThanOrEqual(4.5);
    },
  );
});
