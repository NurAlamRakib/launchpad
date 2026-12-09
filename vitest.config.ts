import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['backend/tests/unit/**/*.test.ts'],
    environment: 'node',
    reporters: ['default', 'json'],
    outputFile: {
      json: 'test-results/unit-results.json',
    },
  },
});
