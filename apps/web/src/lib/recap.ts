/**
 * The month in money: turns one month's figures into the facts the recap page
 * writes up. Pure, so every sentence on the page is backed by a tested number.
 * All amounts are cents.
 */

export interface RecapCategory {
  id: number | null
  name: string | null
  color: string | null
  total: number
}

export interface RecapExpense {
  id: number
  description: string | null
  amount: number
  date: string
  categoryName: string | null
}

export interface RecapBudget {
  categoryId: number
  categoryName: string
  budget: number | null
  spent: number
}

export interface RecapInput {
  month: string // YYYY-MM
  income: number
  expenses: number
  previous: { income: number; expenses: number } | null
  categories: RecapCategory[]
  previousCategories: RecapCategory[]
  expensesList: RecapExpense[]
  budgets: RecapBudget[]
  /** Newest first, any range: the helper picks the month's start and end. */
  netWorthSnapshots: { date: string; netWorth: number }[]
}

export interface CategoryLine extends RecapCategory {
  /** Share of the month's spending, 0..1. */
  share: number
  /** Change vs last month; null when the category had no spending then. */
  change: number | null
}

export interface Recap {
  month: string
  kind: 'empty' | 'saved' | 'overspent'
  income: number
  expenses: number
  /** income − expenses (negative when overspent). */
  net: number
  /** Share of income kept, 0..1; null without income. */
  savingsRate: number | null
  /** Spending change vs last month as a ratio (0.12 = +12%); null without a base. */
  spendChange: number | null
  categories: CategoryLine[]
  /** Biggest increase and decrease vs last month (≥ €10 and only between categories present both months or new). */
  riser: CategoryLine | null
  faller: CategoryLine | null
  biggest: RecapExpense[]
  budgets: { kept: number; total: number; over: { name: string; by: number }[] }
  netWorth: { change: number; end: number } | null
}

const MIN_MOVE = 1000 // €10: smaller swings aren't news

export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 2, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function buildRecap(input: RecapInput): Recap {
  const { month, income, expenses, previous } = input
  const net = income - expenses

  const prevById = new Map(input.previousCategories.map((c) => [c.id, c.total]))
  const categories: CategoryLine[] = input.categories
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((c) => ({
      ...c,
      share: expenses > 0 ? c.total / expenses : 0,
      change: prevById.has(c.id) ? c.total - (prevById.get(c.id) ?? 0) : null,
    }))

  // Movers: compare with last month, counting categories that vanished as a fall.
  const moves = [
    ...categories.map((c) => ({ line: c, delta: c.change ?? c.total })),
    ...input.previousCategories
      .filter((p) => p.total > 0 && !categories.some((c) => c.id === p.id))
      .map((p) => ({ line: { ...p, total: 0, share: 0, change: -p.total }, delta: -p.total })),
  ]
  const hasBase = input.previousCategories.length > 0
  const riserMove = hasBase ? moves.filter((m) => m.delta >= MIN_MOVE).sort((a, b) => b.delta - a.delta)[0] : undefined
  const fallerMove = hasBase ? moves.filter((m) => m.delta <= -MIN_MOVE).sort((a, b) => a.delta - b.delta)[0] : undefined

  const budgeted = input.budgets.filter((b): b is RecapBudget & { budget: number } => b.budget != null && b.budget > 0)
  const over = budgeted
    .filter((b) => b.spent > b.budget)
    .map((b) => ({ name: b.categoryName, by: b.spent - b.budget }))
    .sort((a, b) => b.by - a.by)

  // Net worth: last snapshot on or before month end vs last one before the month.
  const monthEnd = `${month}-31`
  const monthStart = `${month}-01`
  const sorted = [...input.netWorthSnapshots].sort((a, b) => b.date.localeCompare(a.date))
  const end = sorted.find((s) => s.date <= monthEnd && s.date >= monthStart)
  const start = sorted.find((s) => s.date < monthStart)
  const netWorth = end && start ? { change: end.netWorth - start.netWorth, end: end.netWorth } : null

  return {
    month,
    kind: income === 0 && expenses === 0 ? 'empty' : net >= 0 ? 'saved' : 'overspent',
    income,
    expenses,
    net,
    savingsRate: income > 0 ? net / income : null,
    spendChange: previous && previous.expenses > 0 ? (expenses - previous.expenses) / previous.expenses : null,
    categories,
    riser: riserMove?.line ?? null,
    faller: fallerMove?.line ?? null,
    biggest: [...input.expensesList].sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date)).slice(0, 3),
    budgets: { kept: budgeted.length - over.length, total: budgeted.length, over },
    netWorth,
  }
}
