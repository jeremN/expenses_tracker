import { Effect, Schema } from "effect"
import {
  getAccounts,
  getNetWorthTotals,
  getNetWorthSnapshots,
  upsertNetWorthSnapshot,
  deleteNetWorthSnapshot,
} from "@tracker/db"
import { createNetWorthSnapshotSchema } from "@tracker/shared"
import { defineContract, implement, orNotFound, query } from "./core"
import { Empty, IdInput } from "./inputs"

const RangeInput = Schema.Struct({ from: Schema.optionalKey(Schema.String), to: Schema.optionalKey(Schema.String) })

export const getNetWorth = implement(
  defineContract({ name: "get_net_worth", description: "Current net worth: asset and liability totals (cents) from active accounts, plus the account list.", input: Empty }),
  () =>
    Effect.all([query((db) => getNetWorthTotals(db)), query((db) => getAccounts(db))]).pipe(
      Effect.map(([totals, accounts]) => ({
        totalAssets: totals.totalAssets,
        totalLiabilities: totals.totalLiabilities,
        netWorth: totals.totalAssets - totals.totalLiabilities,
        accounts,
      })),
    ),
)

export const listNetWorthSnapshots = implement(
  defineContract({ name: "list_net_worth_snapshots", description: "List net-worth snapshots, optionally within from/to (YYYY-MM).", input: RangeInput }),
  (range) => query((db) => getNetWorthSnapshots(db, range)),
)

export const createNetWorthSnapshotCap = implement(
  defineContract({
    name: "take_net_worth_snapshot",
    description: "Snapshot current net worth (computed server-side from accounts) for a date; one snapshot per day.",
    input: createNetWorthSnapshotSchema,
    mutates: true,
  }),
  ({ date, note }) =>
    Effect.gen(function* () {
      const totals = yield* query((db) => getNetWorthTotals(db))
      return yield* query((db) =>
        upsertNetWorthSnapshot(db, {
          date: date ?? new Date().toISOString().slice(0, 10),
          totalAssets: totals.totalAssets,
          totalLiabilities: totals.totalLiabilities,
          netWorth: totals.totalAssets - totals.totalLiabilities,
          note,
        }),
      )
    }),
)

export const deleteNetWorthSnapshotCap = implement(
  defineContract({ name: "delete_net_worth_snapshot", description: "Delete a net-worth snapshot.", input: IdInput, mutates: true }),
  ({ id }) =>
    query((db) => deleteNetWorthSnapshot(db, id)).pipe(
      Effect.flatMap(orNotFound("Snapshot not found")),
      Effect.as({ success: true as const }),
    ),
)

export const netWorthCapabilities = [getNetWorth, listNetWorthSnapshots, createNetWorthSnapshotCap, deleteNetWorthSnapshotCap]
