import { Effect } from "effect"
import JSZip from "jszip"
import {
  getTransactions,
  getCategories,
  getRecurringRules,
  getInvestmentSnapshots,
  getBankImports,
} from "@tracker/db"
import { toCSV } from "../../csv-writer"
import { DbService } from "../services"

function snakeCaseKeys(
  row: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    out[k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase())] = v
  }
  return out
}

export const buildExport = Effect.gen(function* () {
  const db = yield* DbService

  const [txRows, categories, recurringRows, snapshots, imports] =
    yield* Effect.tryPromise(() =>
      Promise.all([
        getTransactions(db),
        getCategories(db),
        getRecurringRules(db),
        getInvestmentSnapshots(db),
        getBankImports(db),
      ]),
    )

  const txs = (
    txRows as Array<{ transactions: Record<string, unknown> }>
  ).map((r) => r.transactions)
  const rules = (
    recurringRows as Array<{ recurring_rules: Record<string, unknown> }>
  ).map((r) => r.recurring_rules)

  const zip = new JSZip()
  zip.file(
    "transactions.csv",
    toCSV(
      [
        "id",
        "type",
        "amount",
        "description",
        "date",
        "category_id",
        "recurring_id",
        "split_group",
        "created_at",
        "updated_at",
      ],
      txs.map(snakeCaseKeys),
    ),
  )
  zip.file(
    "categories.csv",
    toCSV(
      ["id", "name", "color", "icon", "created_at"],
      categories.map(snakeCaseKeys),
    ),
  )
  zip.file(
    "recurring_rules.csv",
    toCSV(
      [
        "id",
        "type",
        "amount",
        "description",
        "category_id",
        "frequency",
        "start_date",
        "end_date",
        "is_active",
        "created_at",
      ],
      rules.map(snakeCaseKeys),
    ),
  )
  zip.file(
    "investment_snapshots.csv",
    toCSV(
      ["id", "date", "total_value", "note", "created_at"],
      snapshots.map(snakeCaseKeys),
    ),
  )
  zip.file(
    "bank_imports.csv",
    toCSV(
      ["id", "filename", "imported_at", "row_count", "status"],
      imports.map(snakeCaseKeys),
    ),
  )

  return yield* Effect.tryPromise(() =>
    zip.generateAsync({ type: "uint8array" }),
  )
})
