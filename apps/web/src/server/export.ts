import { Effect } from "effect"
import { buildExport } from "./effect/programs/export"
import { RuntimeLayer } from "./effect/services"

import type { SQLiteAsyncDatabase } from "drizzle-orm/sqlite-core/async"
type DB = SQLiteAsyncDatabase<"async", any, any>

export async function buildExportZip(_db: DB): Promise<Uint8Array> {
  return Effect.runPromise(
    buildExport.pipe(Effect.provide(RuntimeLayer)),
  )
}
