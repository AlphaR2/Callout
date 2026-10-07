import base from '@earnduel/eslint-config';

export default [
  ...base,
  // tests read loosely-typed JSON responses
  { files: ['test/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
];
