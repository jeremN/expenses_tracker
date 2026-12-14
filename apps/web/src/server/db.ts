import { drizzle } from 'drizzle-orm/d1'
import { env } from 'cloudflare:workers'

export function getDB() {
  return drizzle(env.expenses_tracker_db)
}
