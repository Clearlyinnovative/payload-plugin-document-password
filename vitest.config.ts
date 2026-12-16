import { defineConfig } from 'vitest/config'

/**
 * Vitest configuration for the document password plugin.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.e2e.test.ts'],
    reporters: ['default'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
})
