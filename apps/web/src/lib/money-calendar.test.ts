import { describe, expect, it } from 'vitest'
import { addPeriod, cumulativeByDay, upcomingOccurrences, type RuleLike } from './money-calendar'

const rule = (over: Partial<RuleLike>): RuleLike => ({ id: 1, frequency: 'monthly', startDate: '2026-01-05', endDate: null, isActive: true, ...over })

describe('addPeriod', () => {
  it('steps weekly, monthly (clamped) and yearly', () => {
    expect(addPeriod('2026-12-29', 'weekly')).toBe('2027-01-05')
    expect(addPeriod('2026-01-31', 'monthly')).toBe('2026-02-28')
    expect(addPeriod('2026-12-15', 'monthly')).toBe('2027-01-15')
    expect(addPeriod('2028-02-29', 'yearly')).toBe('2029-02-28')
  })
})

describe('upcomingOccurrences', () => {
  const today = new Date(2026, 11, 13) // 13 Dec 2026

  it('lists the next occurrences within the window, soonest first', () => {
    const occ = upcomingOccurrences(
      [rule({ id: 1, startDate: '2026-01-05' }), rule({ id: 2, frequency: 'weekly', startDate: '2026-12-01' })],
      today,
    )
    expect(occ.map((o) => [o.rule.id, o.date, o.inDays])).toEqual([
      [2, '2026-12-15', 2],
      [2, '2026-12-22', 9],
      [2, '2026-12-29', 16],
      [1, '2027-01-05', 23],
      [2, '2027-01-05', 23],
      [2, '2027-01-12', 30],
    ])
  })

  it('skips today, paused rules, ended rules and rules starting later', () => {
    expect(upcomingOccurrences([rule({ startDate: '2026-11-13' })], today, 31).map((o) => o.date)).toEqual(['2027-01-13'])
    expect(upcomingOccurrences([rule({ isActive: false })], today)).toEqual([])
    expect(upcomingOccurrences([rule({ endDate: '2026-12-31' })], today)).toEqual([])
    expect(upcomingOccurrences([rule({ startDate: '2027-03-01' })], today)).toEqual([])
  })
})

describe('cumulativeByDay', () => {
  it('builds a running total capped at upToDay', () => {
    const txs = [
      { date: '2026-12-01', amount: 100 },
      { date: '2026-12-01', amount: 50 },
      { date: '2026-12-03', amount: 25 },
      { date: '2026-12-20', amount: 999 },
    ]
    expect(cumulativeByDay(txs, 31, 4)).toEqual([150, 150, 175, 175])
    expect(cumulativeByDay(txs, 31).at(-1)).toBe(1174)
  })
})
