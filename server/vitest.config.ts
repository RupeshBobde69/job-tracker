import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: { DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/jobtracker_test' },
    fileParallelism: false,
    coverage: {
      include: ['src/**'],
      exclude: ['src/index.ts', 'src/initDb.ts'],
      thresholds: { lines: 80, functions: 80, branches: 70, statements: 80 },
    },
  },
});
