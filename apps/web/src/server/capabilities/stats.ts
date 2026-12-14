import { Effect, Schema } from "effect"
import { getMonthlySummary, getCategoryBreakdown } from "@tracker/db"
import { defineContract, implement, query } from "./core"
import { MonthString, YearString } from "./inputs"

export type MonthlySummaryRow = { month: string; income: number; expenses: number; balance: number }
export type CategoryBreakdownRow = { category_id: number | null; category_name: string | null; category_color: string | null; total: number }

const rows = <T>(r: unknown) => ((r as { results?: unknown[] }).results ?? []) as T[]

export const getMonthlySummaryCap = implement(
  defineContract({
    name: "get_monthly_summary",
    description: "Income, expenses and balance (cents) per month for a year (YYYY). Reconciliation entries are excluded.",
    input: Schema.Struct({ year: YearString }),
  }),
  ({ year }) => query((db) => getMonthlySummary(db, year)).pipe(Effect.map(rows<MonthlySummaryRow>)),
)

export const getCategoryBreakdownCap = implement(
  defineContract({
    name: "get_category_breakdown",
    description: "Expense totals (cents) per category for a month (YYYY-MM), largest first.",
    input: Schema.Struct({ month: MonthString }),
  }),
  ({ month }) => query((db) => getCategoryBreakdown(db, month)).pipe(Effect.map(rows<CategoryBreakdownRow>)),
)

export const statsCapabilities = [getMonthlySummaryCap, getCategoryBreakdownCap]
