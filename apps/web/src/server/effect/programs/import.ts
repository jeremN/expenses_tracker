import { Effect } from "effect"
import { transactions, createBankImport, updateBankImportStatus } from "@tracker/db"
import { ImportError } from "@tracker/shared"
import { DbService } from "../services"

export const MAX_IMPORT_ROWS = 5000
const CHUNK = 250

export const processImport = (data: {
  transactions: Array<{
    date: string
    description?: string
    amount: number
    categoryId?: number
  }>
  filename: string
}) =>
  Effect.gen(function* () {
    const db = yield* DbService

    if (data.transactions.length > MAX_IMPORT_ROWS) {
      return yield* new ImportError({
        message: `Import exceeds ${MAX_IMPORT_ROWS}-row limit (got ${data.transactions.length}). Split the file and try again.`,
      })
    }

    const rows = data.transactions
      .filter((tx) => tx.date && tx.amount !== undefined)
      .map((tx) => ({
        type: (tx.amount > 0 ? "income" : "expense") as "income" | "expense",
        amount: Math.abs(tx.amount),
        description: tx.description ?? undefined,
        date: tx.date,
        categoryId: tx.categoryId ?? undefined,
      }))

    const importRecord = yield* Effect.tryPromise({
      try: () =>
        createBankImport(db, {
          filename: data.filename,
          rowCount: 0,
          status: "pending",
        }),
      catch: () =>
        new ImportError({ message: "Failed to create import record" }),
    })

    const insertBatches = Effect.gen(function* () {
      let inserted = 0
      for (let i = 0; i < rows.length; i += CHUNK) {
        const batch = rows.slice(i, i + CHUNK)
        if (batch.length > 0) {
          yield* Effect.tryPromise({
            try: () => db.insert(transactions).values(batch),
            catch: () =>
              new ImportError({
                message: `Failed to insert batch at offset ${i}`,
              }),
          })
          inserted += batch.length
        }
      }
      return inserted
    })

    const inserted: number = yield* insertBatches.pipe(
      Effect.tap((count) =>
        Effect.tryPromise(() =>
          updateBankImportStatus(db, importRecord.id, {
            rowCount: count,
            status:
              count === data.transactions.length ? "completed" : "partial",
          }),
        ).pipe(Effect.catch(() => Effect.succeed(undefined))),
      ),
      Effect.tapError(() =>
        Effect.tryPromise(() =>
          updateBankImportStatus(db, importRecord.id, {
            rowCount: 0,
            status: "partial",
          }),
        ).pipe(Effect.catch(() => Effect.succeed(undefined))),
      ),
    )

    return { imported: inserted, total: data.transactions.length }
  })
