// ESLint (flat config) for the whole repo: Node rules for the server, browser + React Hooks for the client.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  { ignores: ['**/node_modules/**', 'client/dist/**', 'server/data/**', 'server/uploads/**'] },

  js.configs.recommended,
  {
    rules: {
      // ignoreRestSiblings: `const { secret, ...rest } = obj` is how private fields are left out of API responses.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },

  {
    files: ['server/**/*.js', 'scripts/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // Puppeteer scripts: code inside page.evaluate(...) runs in the browser.
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },

  {
    files: ['client/src/**/*.{js,jsx}', 'client/test/**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    // Client tests run in Node with a simulated browser (jsdom).
    files: ['client/test/**/*.{js,jsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    // Vite config runs in Node.
    files: ['client/vite.config.js'],
    languageOptions: { globals: globals.node },
  },
];
