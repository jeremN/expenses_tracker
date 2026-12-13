import { Effect } from "effect"
import { generateMissing } from "./effect/programs/recurring"
import { RuntimeLayer } from "./effect/services"

export async function generateMissingTransactions(): Promise<number> {
  return Effect.runPromise(
    generateMissing.pipe(Effect.provide(RuntimeLayer)),
  )
}
