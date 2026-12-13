import type { BudgetOverviewItem } from '@tracker/shared'

export interface BudgetConcern extends BudgetOverviewItem {
  budget: number // narrowed: concerns are always budgeted
  ratio: number
  over: boolean
}

export interface BudgetSummary {
  totalBudget: number
  totalSpent: number
  overallPct: number
  overallOver: boolean
  concerns: BudgetConcern[]
}

/** Aggregate the month's budget overview and pick the N categories most worth attention. */
export function summarizeBudgets(items: BudgetOverviewItem[], topN = 3): BudgetSummary {
  const budgeted = items.filter((i): i is BudgetOverviewItem & { budget: number } => i.budget != null)
  const totalBudget = budgeted.reduce((sum, i) => sum + i.budget, 0)
  const totalSpent = budgeted.reduce((sum, i) => sum + i.spent, 0)
  const concerns = budgeted
    .map((i) => ({ ...i, ratio: i.budget > 0 ? i.spent / i.budget : 0, over: i.spent > i.budget }))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, topN)
  return {
    totalBudget,
    totalSpent,
    overallPct: totalBudget > 0 ? totalSpent / totalBudget : 0,
    overallOver: totalSpent > totalBudget,
    concerns,
  }
}

export interface PaceExpense {
  categoryId: number | null
  amount: number
  recurringId: number | null
}

export interface BudgetPaceAlert {
  categoryId: number
  categoryName: string
  budget: number
  /** Where the month is heading, in cents. */
  projected: number
}

/** No pace alerts before this day: a few days of data say nothing about the month. */
export const PACE_MIN_DAY = 7
/** Ignore projections within 5% of the budget: that's noise, not a trend. */
export const PACE_TOLERANCE = 1.05
/** A single expense this large (vs the budget) is a lump, not a daily rate. */
export const PACE_LUMP_SHARE = 0.5

/**
 * Budgets heading over by month end, worst first. Recurring spend is fixed
 * (counted as booked, plus recurring bills still due this month); only the
 * variable part is extrapolated by days elapsed, so rent paid on the 3rd
 * doesn't look like a 10x overrun. A single expense worth half the budget or
 * more (rent typed in by hand) is treated as fixed too. Budgets already over
 * are left out: the list already shows them.
 */
export function budgetPaceAlerts(params: {
  items: BudgetOverviewItem[]
  expenses: PaceExpense[]
  upcomingRecurring: { categoryId: number | null; amount: number }[]
  day: number
  daysInMonth: number
}): BudgetPaceAlert[] {
  const { items, expenses, upcomingRecurring, day, daysInMonth } = params
  if (day < PACE_MIN_DAY || day >= daysInMonth) return []
  const sumBy = (rows: { categoryId: number | null; amount: number }[], id: number) =>
    rows.reduce((s, r) => (r.categoryId === id ? s + r.amount : s), 0)

  const alerts: BudgetPaceAlert[] = []
  for (const i of items) {
    if (i.budget == null || i.budget <= 0 || i.spent > i.budget) continue
    const budget = i.budget
    const fixed = sumBy(
      expenses.filter((e) => e.recurringId != null || e.amount >= budget * PACE_LUMP_SHARE),
      i.categoryId,
    )
    const variable = Math.max(0, i.spent - fixed)
    const projected = Math.round(
      i.spent + (variable * (daysInMonth - day)) / day + sumBy(upcomingRecurring, i.categoryId),
    )
    if (projected > i.budget * PACE_TOLERANCE) {
      alerts.push({ categoryId: i.categoryId, categoryName: i.categoryName, budget: i.budget, projected })
    }
  }
  return alerts.sort((a, b) => b.projected / b.budget - a.projected / a.budget)
}
