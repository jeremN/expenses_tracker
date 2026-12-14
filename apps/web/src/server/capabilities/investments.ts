import { Effect, Schema } from "effect"
import { getInvestmentSnapshots, createInvestmentSnapshot, deleteInvestmentSnapshot } from "@tracker/db"
import { createInvestmentSnapshotSchema } from "@tracker/shared"
import { defineContract, implement, orNotFound, query } from "./core"
import { IdInput } from "./inputs"

// Free-form like the original API (no format check on from/to).
const RangeInput = Schema.Struct({ from: Schema.optionalKey(Schema.String), to: Schema.optionalKey(Schema.String) })

export const listInvestmentSnapshots = implement(
  defineContract({ name: "list_investment_snapshots", description: "List investment portfolio snapshots, optionally within from/to (YYYY-MM).", input: RangeInput }),
  (range) => query((db) => getInvestmentSnapshots(db, range)),
)

export const createInvestmentSnapshotCap = implement(
  defineContract({ name: "create_investment_snapshot", description: "Record the portfolio's total value (cents) on a date.", input: createInvestmentSnapshotSchema, mutates: true }),
  (input) => query((db) => createInvestmentSnapshot(db, input)),
)

export const deleteInvestmentSnapshotCap = implement(
  defineContract({ name: "delete_investment_snapshot", description: "Delete an investment snapshot.", input: IdInput, mutates: true }),
  ({ id }) =>
    query((db) => deleteInvestmentSnapshot(db, id)).pipe(
      Effect.flatMap(orNotFound("Investment snapshot not found")),
      Effect.as({ success: true as const }),
    ),
)

export const investmentCapabilities = [listInvestmentSnapshots, createInvestmentSnapshotCap, deleteInvestmentSnapshotCap]
