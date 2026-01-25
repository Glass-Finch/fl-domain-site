import js from '@eslint/js';
import globals from 'globals';

export default [
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 2022,
            sourceType: 'module',
            globals: {
                ...globals.browser,
                ...globals.node,
                // External libraries loaded via CDN
                L: 'readonly',        // Leaflet maps
                Chart: 'readonly',    // Chart.js
                Quill: 'readonly',    // Quill editor
                Hammer: 'readonly',   // Hammer.js (touch gestures)
            }
        },
        rules: {
            // Existing rules
            'no-unused-vars': 'error',
            'no-console': 'off',
            'prefer-const': 'error',

            // Stricter rules (#273) - enforced as errors
            'eqeqeq': 'error',                      // === instead of ==
            'no-var': 'error',                      // let/const only
            'curly': 'error',                       // braces required
            'no-throw-literal': 'error',            // throw Error objects
            'no-return-await': 'error',             // no unnecessary await
            'no-duplicate-imports': 'error',        // single import per module
            'no-template-curly-in-string': 'error', // catch ${} in regular strings
        }
    },
    // Test files - add vitest globals
    {
        files: ['tests/**/*.js'],
        languageOptions: {
            globals: {
                describe: 'readonly',
                it: 'readonly',
                expect: 'readonly',
                beforeEach: 'readonly',
                afterEach: 'readonly',
                beforeAll: 'readonly',
                afterAll: 'readonly',
                vi: 'readonly',
            }
        }
    },
    {
        ignores: [
            'node_modules/**',
            '*-config.js',
            '**/*-config.js',  // Generated config files in subdirs
            'coverage/**',
        ]
    }
];
