import { defineConfig } from 'tsup';

// One ESM bundle for the server host. The workspace packages are bundled in; npm dependencies stay external (installed by pnpm).
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: [/^@earnduel\//],
});
