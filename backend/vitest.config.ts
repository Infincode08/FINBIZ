import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://infincode_app:infincode_app@localhost:5432/business_manager_test',
      MIGRATION_DATABASE_URL:
        process.env.TEST_MIGRATION_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/business_manager_test',
      NODE_ENV: 'test',
      STORAGE_DIR: './storage-test',
    },
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
})
