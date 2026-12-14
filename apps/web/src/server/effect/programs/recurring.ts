import { Effect } from "effect"
import {
  getActiveRecurringRules,
  getLastGeneratedTransaction,
  createTransaction,
} from "@tracker/db"
import { DbService } from "../services"

function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function addPeriod(dateStr: string, frequency: string): string {
  const [y, m, d] = dateStr.split("-").map(Number)
  switch (frequency) {
    case "weekly":
      return formatDate(new Date(y, m - 1, d + 7))
    case "monthly": {
      const targetYear = m === 12 ? y + 1 : y
      const targetMonth0 = m === 12 ? 0 : m
      const lastDay = new Date(targetYear, targetMonth0 + 1, 0).getDate()
      return formatDate(new Date(targetYear, targetMonth0, Math.min(d, lastDay)))
    }
    case "yearly": {
      const lastDay = new Date(y + 1, m, 0).getDate()
      return formatDate(new Date(y + 1, m - 1, Math.min(d, lastDay)))
    }
    default:
      return dateStr
  }
}

export const generateMissing = Effect.gen(function* () {
  const db = yield* DbService
  const rules = yield* Effect.tryPromise(() => getActiveRecurringRules(db))
  const todayStr = formatDate(new Date())
  let totalGenerated = 0

  for (const rule of rules) {
    const lastTx = yield* Effect.tryPromise(() =>
      getLastGeneratedTransaction(db, rule.id),
    )

    let nextDate: string
    if (lastTx) {
      nextDate = addPeriod(lastTx.date, rule.frequency)
    } else {
      nextDate = rule.startDate
    }

    while (nextDate <= todayStr) {
      if (rule.endDate && nextDate > rule.endDate) break

      const createEffect = Effect.tryPromise(() =>
        createTransaction(db, {
          type: rule.type,
          amount: rule.amount,
          description: rule.description ?? undefined,
          date: nextDate,
          categoryId: rule.categoryId ?? undefined,
          recurringId: rule.id,
        }),
      ).pipe(
        Effect.map((): boolean => true),
        Effect.catch((e) => {
          const original = e.cause
          if (
            original instanceof Error &&
            original.message.includes("UNIQUE")
          ) {
            return Effect.succeed(false as boolean)
          }
          return Effect.die(original ?? e)
        }),
      )
      const created: boolean = yield* createEffect

      if (created) totalGenerated++
      nextDate = addPeriod(nextDate, rule.frequency)
    }
  }

  return totalGenerated
})
