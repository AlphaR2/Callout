import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/* the app's own "@/…" imports, shared by both projects */
const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

/**
 * Two test suites in one run:
 * - `web`: our own tests in `test/`, in Node.
 * - `callout`: the founder's Callout library tests in `tests/`, exactly as shipped with the library (its own
 *   `vitest.config.ts`): jsdom, the React plugin, `tests/setup.ts`, globals, no CSS, a 20 s timeout. The library runs
 *   its simulation inside these tests only; the shipped app never starts it.
 */
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { resolve: { alias }, test: { name: 'web', include: ['test/**/*.test.ts'], exclude: ['test/callout/**'] } },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: 'callout',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['tests/setup.ts'],
          /* his tests, plus ours that exercise his library in a browser-like environment (test/callout) */
          include: [
            'tests/**/*.test.ts',
            'tests/**/*.test.tsx',
            'test/callout/**/*.test.ts',
            'test/callout/**/*.test.tsx',
          ],
          css: false,
          testTimeout: 20000,
        },
      },
    ],
  },
});
