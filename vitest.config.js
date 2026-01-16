import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'jsdom',
        include: ['tests/**/*.test.js'],
        globals: true,
        setupFiles: ['./tests/setup.js'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'html'],
            include: ['js/**/*.js', 'stats/js/**/*.js', 'shared/**/*.js', 'rsvp/**/*.js'],
            exclude: ['node_modules/**', 'tests/**', '**/*.config.js']
        }
    }
});
