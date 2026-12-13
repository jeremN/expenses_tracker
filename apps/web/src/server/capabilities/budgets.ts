import { Effect, Schema } from "effect"
import { getBudgets, getBudgetOverview, upsertBudget, deleteBudget } from "@tracker/db"
import { upsertBudgetSchema } from "@tracker/shared"
import { defineContract, implement, orNotFound, query } from "./core"
import { Empty, MonthString, PositiveInt } from "./inputs"

export type BudgetOverviewRow = {
  category_id: number
  category_name: string
  category_color: string | null
  budget: number | null
  spent: number
}

export const listBudgets = implement(
  defineContract({ name: "list_budgets", description: "List monthly budgets per category (amounts in cents).", input: Empty }),
  () => query((db) => getBudgets(db)),
)

export const getBudgetOverviewCap = implement(
  defineContract({
    name: "get_budget_overview",
    description: "Every category with its monthly budget and expense spend for a month (YYYY-MM, default current).",
    input: Schema.Struct({ month: Schema.optionalKey(MonthString) }),
  }),
  ({ month }) =>
    query((db) => getBudgetOverview(db, month ?? new Date().toISOString().slice(0, 7))).pipe(
      Effect.map((r) => ((r as { results?: unknown[] }).results ?? []) as BudgetOverviewRow[]),
    ),
)

export const upsertBudgetCap = implement(
  defineContract({ name: "set_budget", description: "Create or update a category's monthly budget (cents).", input: upsertBudgetSchema, mutates: true }),
  ({ categoryId, amount }) => query((db) => upsertBudget(db, categoryId, amount)),
)

export const deleteBudgetCap = implement(
  defineContract({ name: "delete_budget", description: "Remove a category's budget.", input: Schema.Struct({ categoryId: PositiveInt }), mutates: true }),
  ({ categoryId }) =>
    query((db) => deleteBudget(db, categoryId)).pipe(
      Effect.flatMap(orNotFound("Budget not found")),
      Effect.as({ success: true as const }),
    ),
)

export const budgetCapabilities = [listBudgets, getBudgetOverviewCap, upsertBudgetCap, deleteBudgetCap]
