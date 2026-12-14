import { describe, it, expect } from 'vitest'
import { makeTestDb } from '~/test/make-test-db'
import {
  createCategory,
  createTransaction,
  getTransactions,
  countTransactions,
  summarizeTransactions,
  splitTransaction,
  unsplitTransaction,
  createRecurringRule,
  getLastGeneratedTransaction,
} from '@tracker/db'

async function seed() {
  const db = await makeTestDb()
  const food = await createCategory(db, { name: 'Restaurants' })
  await createTransaction(db, { type: 'expense', amount: 100, date: '2026-06-01', description: 'lunch', categoryId: food.id })
  await createTransaction(db, { type: 'expense', amount: 200, date: '2026-06-02', description: 'dinner', categoryId: food.id })
  await createTransaction(db, { type: 'income', amount: 300, date: '2026-06-03', description: 'salary' })
  return { db, food }
}

describe('getTransactions pagination + search', () => {
  it('orders by date desc and applies limit/offset', async () => {
    const { db } = await seed()
    const page1 = await getTransactions(db, { limit: 2, offset: 0 })
    expect(page1.map((r) => r.transactions.date)).toEqual(['2026-06-03', '2026-06-02'])
    const page2 = await getTransactions(db, { limit: 2, offset: 2 })
    expect(page2.map((r) => r.transactions.date)).toEqual(['2026-06-01'])
  })

  it('search matches description OR category name', async () => {
    const { db } = await seed()
    const byDesc = await getTransactions(db, { search: 'lunch' })
    expect(byDesc).toHaveLength(1)
    const byCat = await getTransactions(db, { search: 'Restaurant' })
    expect(byCat).toHaveLength(2) // both Restaurants rows
  })

  it('countTransactions honors the same filters', async () => {
    const { db } = await seed()
    expect((await countTransactions(db))?.value).toBe(3)
    expect((await countTransactions(db, { type: 'expense' }))?.value).toBe(2)
    expect((await countTransactions(db, { search: 'salary' }))?.value).toBe(1)
  })

  it('filters by inclusive amount range', async () => {
    const { db } = await seed()
    const rows = await getTransactions(db, { minAmount: 200, maxAmount: 300 })
    expect(rows.map((r) => r.transactions.amount).sort()).toEqual([200, 300])
    expect((await countTransactions(db, { minAmount: 250 }))?.value).toBe(1)
  })

  it('summarizeTransactions totals income and expense for the filters', async () => {
    const { db } = await seed()
    expect(await summarizeTransactions(db)).toEqual({ count: 3, income: 300, expense: 300 })
    expect(await summarizeTransactions(db, { search: 'Restaurant' })).toEqual({ count: 2, income: 0, expense: 300 })
    expect(await summarizeTransactions(db, { search: 'nothing' })).toEqual({ count: 0, income: 0, expense: 0 })
  })
})

describe('split transactions', () => {
  async function seedSplit() {
    const db = await makeTestDb()
    const groceries = await createCategory(db, { name: 'Groceries' })
    const home = await createCategory(db, { name: 'Home' })
    const tx = await createTransaction(db, { type: 'expense', amount: 10000, date: '2026-06-05', description: 'Supermarket', categoryId: groceries.id })
    return { db, groceries, home, tx }
  }

  it('splits into parts that keep date, description and type, sharing the group', async () => {
    const { db, groceries, home, tx } = await seedSplit()
    const r = await splitTransaction(db, tx.id, [{ categoryId: groceries.id, amount: 6000 }, { categoryId: home.id, amount: 4000 }])
    expect('parts' in r && r.parts.map((p) => [p.id === tx.id, p.categoryId, p.amount, p.splitGroup, p.date, p.description])).toEqual([
      [true, groceries.id, 6000, tx.id, '2026-06-05', 'Supermarket'],
      [false, home.id, 4000, tx.id, '2026-06-05', 'Supermarket'],
    ])
    expect(await summarizeTransactions(db)).toEqual({ count: 2, income: 0, expense: 10000 })
    expect((await getTransactions(db, { categoryId: home.id })).map((r) => r.transactions.amount)).toEqual([4000])
  })

  it('rejects parts that do not add up, and unknown ids, without writing', async () => {
    const { db, groceries, home, tx } = await seedSplit()
    expect(await splitTransaction(db, tx.id, [{ categoryId: groceries.id, amount: 6000 }, { categoryId: home.id, amount: 3000 }]))
      .toEqual({ error: 'AMOUNT_MISMATCH', expected: 10000, got: 9000 })
    expect(await splitTransaction(db, 999, [{ categoryId: home.id, amount: 1 }, { categoryId: home.id, amount: 1 }]))
      .toEqual({ error: 'NOT_FOUND' })
    expect((await countTransactions(db))?.value).toBe(1)
  })

  it('re-splitting a part keeps the same group', async () => {
    const { db, groceries, home, tx } = await seedSplit()
    const first = await splitTransaction(db, tx.id, [{ categoryId: groceries.id, amount: 6000 }, { categoryId: home.id, amount: 4000 }])
    const second = 'parts' in first ? first.parts[1] : null
    const again = await splitTransaction(db, second!.id, [{ categoryId: home.id, amount: 1000 }, { categoryId: groceries.id, amount: 3000 }])
    expect('parts' in again && again.parts.map((p) => p.amount)).toEqual([6000, 1000, 3000])
  })

  it('unsplit joins the parts back into the first row with the total', async () => {
    const { db, groceries, home, tx } = await seedSplit()
    await splitTransaction(db, tx.id, [{ categoryId: groceries.id, amount: 6000 }, { categoryId: home.id, amount: 4000 }])
    const joined = await unsplitTransaction(db, tx.id)
    expect(joined).toMatchObject({ id: tx.id, amount: 10000, categoryId: groceries.id, splitGroup: null })
    expect((await countTransactions(db))?.value).toBe(1)
    expect(await unsplitTransaction(db, 12345)).toBeUndefined()
  })

  it('a split recurring transaction keeps its recurring link on the original row', async () => {
    const { db, groceries, home } = await seedSplit()
    const rule = await createRecurringRule(db, { type: 'expense', amount: 5000, description: 'Box', categoryId: groceries.id, frequency: 'monthly', startDate: '2026-06-01' })
    const gen = await createTransaction(db, { type: 'expense', amount: 5000, date: '2026-06-01', description: 'Box', categoryId: groceries.id, recurringId: rule.id })
    await splitTransaction(db, gen.id, [{ categoryId: groceries.id, amount: 3000 }, { categoryId: home.id, amount: 2000 }])
    const last = await getLastGeneratedTransaction(db, rule.id)
    expect(last).toMatchObject({ id: gen.id, date: '2026-06-01', amount: 3000 })
  })
})
