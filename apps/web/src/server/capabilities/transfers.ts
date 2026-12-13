import { Effect, Schema } from "effect"
import { getTransfers } from "@tracker/db"
import { createTransferSchema } from "@tracker/shared"
import * as transferProgram from "~/server/effect/programs/transfer"
import { defineContract, implement, query } from "./core"
import { IdInput, PositiveInt } from "./inputs"

export const listTransfers = implement(
  defineContract({ name: "list_transfers", description: "List asset transfers between accounts, newest first.", input: Schema.Struct({ limit: Schema.optionalKey(PositiveInt) }) }),
  ({ limit }) => query((db) => getTransfers(db, limit)),
)

export const createTransferCap = implement(
  defineContract({
    name: "create_transfer",
    description: "Move an amount (cents) between manual accounts. One leg may be omitted for money entering/leaving; countAsCashFlow then books income/expense.",
    input: createTransferSchema,
    mutates: true,
  }),
  (input) => transferProgram.create(input),
)

export const deleteTransferCap = implement(
  defineContract({ name: "delete_transfer", description: "Delete a transfer and reverse its effect on account values.", input: IdInput, mutates: true }),
  ({ id }) => transferProgram.remove(id).pipe(Effect.as({ success: true as const })),
)

export const transferCapabilities = [listTransfers, createTransferCap, deleteTransferCap]
