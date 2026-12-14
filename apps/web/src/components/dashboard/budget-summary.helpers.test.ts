import { describe, it, expect } from 'vitest'
import { summarizeBudgets, budgetPaceAlerts } from './budget-summary.helpers'
import type { BudgetOverviewItem } from '@tracker/shared'

const item = (name: string, budget: number | null, spent: number): BudgetOverviewItem => ({
  categoryId: name.length, categoryName: name, categoryColor: null, budget, spent,
})

describe('summarizeBudgets', () => {
  it('totals only budgeted categories and flags overall over', () => {
    const s = summarizeBudgets([item('A', 10000, 12000), item('B', 20000, 5000), item('C', null, 9999)])
    expect(s.totalBudget).toBe(30000)
    expect(s.totalSpent).toBe(17000)
    expect(s.overallOver).toBe(false)
  })

  it('returns top-N concerns ordered by spend ratio, over-budget first', () => {
    const s = summarizeBudgets(
      [item('Under', 10000, 1000), item('Over', 10000, 15000), item('Near', 10000, 9000), item('NoBudget', null, 5000)],
      2,
    )
    expect(s.concerns.map((c) => c.categoryName)).toEqual(['Over', 'Near'])
  })

  it('has no concerns when nothing is budgeted', () => {
    const s = summarizeBudgets([item('X', null, 100)])
    expect(s.totalBudget).toBe(0)
    expect(s.concerns).toEqual([])
  })
})

describe('budgetPaceAlerts', () => {
  const groceries: BudgetOverviewItem = { categoryId: 1, categoryName: 'Groceries', categoryColor: null, budget: 40000, spent: 20000 }
  const rent: BudgetOverviewItem = { categoryId: 2, categoryName: 'Rent', categoryColor: null, budget: 130000, spent: 120000 }
  const base = { upcomingRecurring: [], daysInMonth: 30 }

  it('extrapolates variable spend: half the budget by day 10 heads over', () => {
    const alerts = budgetPaceAlerts({ ...base, items: [groceries], expenses: [{ categoryId: 1, amount: 12000, recurringId: null }, { categoryId: 1, amount: 8000, recurringId: null }], day: 10 })
    expect(alerts).toEqual([{ categoryId: 1, categoryName: 'Groceries', budget: 40000, projected: 60000 }])
  })

  it('does not extrapolate recurring spend (rent paid early is not an overrun)', () => {
    const alerts = budgetPaceAlerts({ ...base, items: [rent], expenses: [{ categoryId: 2, amount: 120000, recurringId: 9 }], day: 10 })
    expect(alerts).toEqual([])
  })

  it('treats a single large expense as a lump, not a daily rate', () => {
    const alerts = budgetPaceAlerts({ ...base, items: [rent], expenses: [{ categoryId: 2, amount: 120000, recurringId: null }], day: 10 })
    expect(alerts).toEqual([])
  })

  it('adds recurring bills still due this month', () => {
    const item = { ...rent, spent: 0 }
    const alerts = budgetPaceAlerts({ ...base, items: [item], expenses: [], upcomingRecurring: [{ categoryId: 2, amount: 140000 }], day: 10 })
    expect(alerts.map((a) => a.projected)).toEqual([140000])
  })

  it('stays quiet in the first week, within tolerance, and for budgets already over', () => {
    const early = budgetPaceAlerts({ ...base, items: [groceries], expenses: [], day: 6 })
    expect(early).toEqual([])
    const near = budgetPaceAlerts({ ...base, items: [{ ...groceries, spent: 27000 }], expenses: [], day: 20 }) // projects 40500, +1%
    expect(near).toEqual([])
    const over = budgetPaceAlerts({ ...base, items: [{ ...groceries, spent: 50000 }], expenses: [], day: 10 })
    expect(over).toEqual([])
  })

  it('orders the worst overrun first', () => {
    const a = { ...groceries, categoryId: 3, categoryName: 'A', spent: 15000 } // 45000
    const b = { ...groceries, categoryId: 4, categoryName: 'B', spent: 20000 } // 60000
    const alerts = budgetPaceAlerts({ ...base, items: [a, b], expenses: [], day: 10 })
    expect(alerts.map((x) => x.categoryName)).toEqual(['B', 'A'])
  })
})
