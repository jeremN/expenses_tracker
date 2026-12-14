import { Effect, Schema } from "effect"
import { getCategories, getCategorizedDescriptions, getTransactions } from "@tracker/db"
import { processImport, MAX_IMPORT_ROWS } from "~/server/effect/programs/import"
import { defineContract, implement, query } from "./core"

const DateString = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/))

const importTransactionSchema = Schema.Struct({
  date: DateString,
  description: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(500))),
  amount: Schema.Number.check(Schema.isInt()),
  categoryId: Schema.optionalKey(Schema.Number.check(Schema.isInt(), Schema.isGreaterThan(0))),
})

export const importPayloadSchema = Schema.Struct({
  transactions: Schema.Array(importTransactionSchema).check(Schema.isMinLength(1), Schema.isMaxLength(MAX_IMPORT_ROWS)),
  filename: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(255)),
})

export const importTransactionsCap = implement(
  defineContract({
    name: "import_transactions",
    description: `Bulk-import transactions (max ${MAX_IMPORT_ROWS}). amount is signed cents: positive = income, negative = expense.`,
    input: importPayloadSchema,
    mutates: true,
  }),
  ({ transactions, filename }) => processImport({ transactions: [...transactions], filename }),
)

export const duplicateCheckSchema = Schema.Struct({
  rows: Schema.Array(Schema.Struct({ date: DateString, amount: Schema.Number.check(Schema.isInt()) })).check(
    Schema.isMaxLength(MAX_IMPORT_ROWS),
  ),
})

export const findDuplicateTransactions = implement(
  defineContract({
    name: "find_duplicate_transactions",
    description: "Given candidate rows (date + signed cents), return those that already exist as transactions.",
    input: duplicateCheckSchema,
  }),
  ({ rows }) =>
    Effect.gen(function* () {
      // Only query months relevant to the candidate rows.
      const months = [...new Set(rows.map((r) => r.date.substring(0, 7)))]
      const results = yield* Effect.all(months.map((month) => query((db) => getTransactions(db, { month }))), {
        concurrency: "unbounded",
      })
      const existing = new Set<string>()
      for (const { transactions: tx } of results.flat()) {
        existing.add(`${tx.date}:${tx.type === "income" ? tx.amount : -tx.amount}`)
      }
      return rows.filter((r) => existing.has(`${r.date}:${r.amount}`)).map((r) => ({ date: r.date, amount: r.amount }))
    }),
)

export type CategorySuggestion = { description: string; categoryId: number; categoryName: string }

const MIN_PARTIAL_MATCH_LEN = 4

export const suggestCategoriesSchema = Schema.Struct({
  descriptions: Schema.Array(Schema.String).check(Schema.isMaxLength(MAX_IMPORT_ROWS)),
})

export const suggestCategoriesCap = implement(
  defineContract({
    name: "suggest_categories",
    description:
      "Suggest a category for each description, learned from how existing transactions with the same or similar descriptions were categorized.",
    input: suggestCategoriesSchema,
  }),
  ({ descriptions }) =>
    Effect.gen(function* () {
      const [descRows, categories] = yield* Effect.all([
        query((db) => getCategorizedDescriptions(db)),
        query((db) => getCategories(db)),
      ])

      // description (lowercase) -> categoryId -> count
      const descCategoryCount = new Map<string, Map<number, number>>()
      for (const row of ((descRows as { results?: unknown[] }).results ?? []) as Array<{ description: string; category_id: number; cnt: number }>) {
        const desc = row.description.toLowerCase()
        if (!descCategoryCount.has(desc)) descCategoryCount.set(desc, new Map())
        descCategoryCount.get(desc)!.set(row.category_id, row.cnt)
      }
      const categoryMap = new Map(categories.map((c) => [c.id, c.name]))

      const bestCategory = (counts: Map<number, number>) => {
        let bestId = 0
        let bestCount = 0
        for (const [catId, count] of counts) {
          if (count > bestCount) {
            bestCount = count
            bestId = catId
          }
        }
        return bestId && categoryMap.has(bestId) ? bestId : null
      }

      const suggestions: CategorySuggestion[] = []
      for (const desc of new Set(descriptions.map((d) => d.toLowerCase().trim()))) {
        if (!desc) continue

        // Exact match wins.
        const exact = descCategoryCount.get(desc)
        const exactBest = exact ? bestCategory(exact) : null
        if (exactBest) {
          suggestions.push({ description: desc, categoryId: exactBest, categoryName: categoryMap.get(exactBest)! })
          continue
        }

        // Partial match: aggregate every overlapping known description. Short
        // strings are skipped so single characters don't match everything.
        if (desc.length < MIN_PARTIAL_MATCH_LEN) continue
        const aggregated = new Map<number, number>()
        for (const [existingDesc, counts] of descCategoryCount) {
          if (existingDesc.length < MIN_PARTIAL_MATCH_LEN) continue
          if (existingDesc.includes(desc) || desc.includes(existingDesc)) {
            for (const [catId, count] of counts) aggregated.set(catId, (aggregated.get(catId) ?? 0) + count)
          }
        }
        const best = bestCategory(aggregated)
        if (best) suggestions.push({ description: desc, categoryId: best, categoryName: categoryMap.get(best)! })
      }
      return suggestions
    }),
)

export const importCapabilities = [importTransactionsCap, findDuplicateTransactions, suggestCategoriesCap]
