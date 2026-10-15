#!/usr/bin/env node
// `pnpm gen:module <name>`: scaffold a server module: apps/server/src/modules/<name>/{README.md,service.ts} and a test
// stub apps/server/test/<name>.test.ts. Then declare its routes in packages/contract first (docs/RULES.md rule 4) and register
// them from app.ts. Refuses to overwrite anything.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const name = process.argv[2];
if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) {
  console.error('usage: pnpm gen:module <name>   (lowercase letters, digits and dashes)');
  process.exit(2);
}
const server = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'apps/server');
const dir = join(server, 'src/modules', name);
const test = join(server, 'test', `${name}.test.ts`);
if (existsSync(dir) || existsSync(test)) {
  console.error(`${name} already exists`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });
writeFileSync(
  join(dir, 'README.md'),
  `# ${name}

What this part owns, in one sentence.

## Files
- \`service.ts\`: …

## Depends on
Which modules and packages it imports (\`pnpm boundaries\` lists them).

## Settings
The environment variables it reads (declared in \`src/core/env.ts\`, documented in \`.env.example\`).

## Tests
\`apps/server/test/${name}.test.ts\`

## Notes
What the next person must know.
`,
);
writeFileSync(
  join(dir, 'service.ts'),
  `// ${name}: what this part does and why it is separate (the first lines of a module say it, as in the others).
export interface ${name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())}Deps {
  clock: () => number;
}

export function create${name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())}Service(_d: ${name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())}Deps) {
  return {};
}
`,
);
writeFileSync(
  test,
  `import { expect, test } from 'vitest';

test('${name}: the first behaviour worth pinning', () => {
  expect(true).toBe(true);
});
`,
);
console.log(`created apps/server/src/modules/${name}/ and apps/server/test/${name}.test.ts`);
