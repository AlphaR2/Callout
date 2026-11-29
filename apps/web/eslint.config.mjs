import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // the founder's Callout library, its tests and prototype stay exactly as shipped; they are checked by their own
    // type settings (tsconfig.callout.json) and tests, and covered by our security review instead of our style rules
    'src/callout/**',
    'tests/**',
    'reference/**',
    '.tsbuild/**',
  ]),
]);

export default eslintConfig;
