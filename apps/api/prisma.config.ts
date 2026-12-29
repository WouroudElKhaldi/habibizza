import { defineConfig } from 'prisma/config'

// Structure changes run as the user `migrate`, never as `app` (docs/07-database/migration-plan.md).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
})
