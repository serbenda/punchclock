// ESLint flat config (ESLint 9). Run with `npm run lint`.
// No plugins or presets, so it runs with a bare `npx eslint` and no install.

const browser = {
  window: 'readonly', document: 'readonly', navigator: 'readonly', localStorage: 'readonly',
  crypto: 'readonly', console: 'readonly', URL: 'readonly', URLSearchParams: 'readonly',
  Blob: 'readonly', FormData: 'readonly', TextEncoder: 'readonly', setInterval: 'readonly', setTimeout: 'readonly',
  clearInterval: 'readonly', clearTimeout: 'readonly', globalThis: 'readonly',
};

export default [
  // Third-party bundles copied by `npm run vendor`: checked by their SHA-384, not linted.
  { ignores: ['js/vendor/**'] },
  {
    files: ['js/**/*.js', 'tests/**/*.js', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: browser },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always'],
      'no-debugger': 'error',
      'no-console': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-shadow': 'error',
      curly: ['error', 'multi-line'],
    },
  },
  {
    files: ['sw.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'script',
      globals: { self: 'readonly', caches: 'readonly', fetch: 'readonly', Response: 'readonly', URL: 'readonly', Promise: 'readonly', setTimeout: 'readonly' },
    },
    rules: { 'no-undef': 'error', 'no-unused-vars': 'error', 'prefer-const': 'error', eqeqeq: ['error', 'always'] },
  },
];
