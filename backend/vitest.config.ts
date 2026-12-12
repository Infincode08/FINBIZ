import { defineConfig } from 'vitest/config'
export default defineConfig({ test: { env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/business_manager_test', NODE_ENV: 'test' }, fileParallelism: false } })
