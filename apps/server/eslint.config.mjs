import base from '@earnduel/eslint-config';

export default [
  ...base,
  // tests read loosely-typed JSON responses
  { files: ['test/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  // command-line tools print their results: that is their output, not logging
  { files: ['src/tools/**'], rules: { 'no-console': 'off' } },
];
