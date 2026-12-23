import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { environment: 'node', globals: true, testTimeout: 30000, hookTimeout: 60000, fileParallelism: false,
    env: { NODE_ENV: 'test', DB_NAME: process.env.TEST_DB_NAME ?? 'jogan_test' } },
});
