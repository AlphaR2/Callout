// The canvas mirrors the kit's colours (it cannot read CSS variables headless). If tokens.css changes, this fails.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { C, C_VARS } from '../src/tokens';

test('every stage colour is the kit token it mirrors', () => {
  const css = readFileSync(join(import.meta.dirname, '../../ui/tokens.css'), 'utf8');
  for (const [k, v] of Object.entries(C_VARS)) {
    const m = new RegExp(v + ':\\s*(#[0-9A-Fa-f]{6})').exec(css);
    expect(m, v + ' is in tokens.css').toBeTruthy();
    expect(C[k as keyof typeof C].toUpperCase(), k).toBe(m![1]!.toUpperCase());
  }
});
