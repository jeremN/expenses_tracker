import { describe, it, expect } from 'vitest'
import { buildRecap, previousMonth, nextMonth, type RecapInput } from './recap'

const base: RecapInput = {
  month: '2026-11',
  income: 300000,
  expenses: 200000,
  previous: { income: 300000, expenses: 160000 },
  categories: [
    { id: 1, name: 'Housing', color: null, total: 120000 },
    { id: 2, name: 'Groceries', color: null, total: 50000 },
    { id: 3, name: 'Dining out', color: null, total: 30000 },
  ],
  previousCategories: [
    { id: 1, name: 'Housing', color: null, total: 120000 },
    { id: 2, name: 'Groceries', color: null, total: 30000 },
    { id: 4, name: 'Travel', color: null, total: 10000 },
  ],
  expensesList: [
    { id: 1, description: 'Rent', amount: 120000, date: '2026-11-01', categoryName: 'Housing' },
    { id: 2, description: 'Market', amount: 5000, date: '2026-11-03', categoryName: 'Groceries' },
    { id: 3, description: 'Dinner', amount: 9000, date: '2026-11-08', categoryName: 'Dining out' },
    { id: 4, description: 'Shop', amount: 9000, date: '2026-11-02', categoryName: 'Groceries' },
  ],
  budgets: [
    { categoryId: 2, categoryName: 'Groceries', budget: 40000, spent: 50000 },
    { categoryId: 3, categoryName: 'Dining out', budget: 40000, spent: 30000 },
    { categoryId: 5, categoryName: 'Fun', budget: null, spent: 0 },
  ],
  netWorthSnapshots: [
    { date: '2026-12-01', netWorth: 999 },
    { date: '2026-11-30', netWorth: 1_900_000 },
    { date: '2026-10-31', netWorth: 1_800_000 },
  ],
}

describe('buildRecap', () => {
  it('works out what was kept and how spending moved', () => {
    const r = buildRecap(base)
    expect(r).toMatchObject({ kind: 'saved', net: 100000, savingsRate: 1 / 3, spendChange: 0.25 })
  })

  it('ranks categories with share and change (null when new this month)', () => {
    const r = buildRecap(base)
    expect(r.categories.map((c) => [c.name, c.share, c.change])).toEqual([
      ['Housing', 0.6, 0],
      ['Groceries', 0.25, 20000],
      ['Dining out', 0.15, null],
    ])
  })

  it('names the biggest riser and faller, counting a category that vanished', () => {
    const r = buildRecap(base)
    expect(r.riser?.name).toBe('Dining out') // new: +300 beats Groceries +200
    expect(r.faller).toMatchObject({ name: 'Travel', change: -10000, total: 0 })
  })

  it('ignores small moves and has no movers without a previous month', () => {
    const quiet = buildRecap({ ...base, categories: base.previousCategories.map((c) => ({ ...c, total: c.total + 500 })) })
    expect(quiet.riser).toBeNull()
    const first = buildRecap({ ...base, previous: null, previousCategories: [] })
    expect([first.riser, first.faller, first.spendChange]).toEqual([null, null, null])
  })

  it('lists the three biggest purchases, earliest first on ties', () => {
    expect(buildRecap(base).biggest.map((e) => e.id)).toEqual([1, 4, 3])
  })

  it('counts budgets kept and over (unbudgeted ignored)', () => {
    expect(buildRecap(base).budgets).toEqual({ kept: 1, total: 2, over: [{ name: 'Groceries', by: 10000 }] })
  })

  it('takes net worth change across the month from snapshots', () => {
    expect(buildRecap(base).netWorth).toEqual({ change: 100000, end: 1_900_000 })
    expect(buildRecap({ ...base, netWorthSnapshots: [{ date: '2026-11-30', netWorth: 5 }] }).netWorth).toBeNull()
  })

  it('reports overspending and empty months', () => {
    expect(buildRecap({ ...base, income: 100000 })).toMatchObject({ kind: 'overspent', net: -100000, savingsRate: -1 })
    expect(buildRecap({ ...base, income: 0, expenses: 0, categories: [] })).toMatchObject({ kind: 'empty', savingsRate: null })
  })
})

describe('month stepping', () => {
  it('crosses year boundaries', () => {
    expect(previousMonth('2026-01')).toBe('2025-12')
    expect(nextMonth('2026-12')).toBe('2027-01')
  })
})
