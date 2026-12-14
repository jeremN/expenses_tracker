import { Effect } from "effect"
import {
  processImport as processImportProgram,
  MAX_IMPORT_ROWS,
} from "./effect/programs/import"
import { RuntimeLayer } from "./effect/services"
import { toAppError } from "@tracker/shared"

export { MAX_IMPORT_ROWS }

export async function processImport(data: {
  transactions: Array<{
    date: string
    description?: string
    amount: number
    categoryId?: number
  }>
  filename: string
}) {
  return Effect.runPromise(
    processImportProgram(data).pipe(
      Effect.catch((e) => Effect.fail(toAppError(e))),
      Effect.provide(RuntimeLayer),
    ),
  )
}
