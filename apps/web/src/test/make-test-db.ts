import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const migrationsFolder = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../packages/db/drizzle',
)

export async function makeTestDb() {
  const client = createClient({ url: ':memory:' })
  const db = drizzle({ client })
  await migrate(db, { migrationsFolder })
  return db
}

export type TestDb = Awaited<ReturnType<typeof makeTestDb>>
