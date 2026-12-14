import { describe, expect, it } from 'vitest'
import { filterRange, lastMonths, niceTicks, pctChange, rangeStart } from './scale'

describe('niceTicks', () => {
  it('produces round steps covering the max, starting at 0', () => {
    expect(niceTicks(360000)).toEqual([0, 100000, 200000, 300000, 400000])
    expect(niceTicks(47000)).toEqual([0, 20000, 40000, 60000])
  })
  it('handles empty data', () => {
    expect(niceTicks(0)).toEqual([0, 1])
  })
})

describe('pctChange', () => {
  it('returns null without a baseline', () => {
    expect(pctChange(10, 0)).toBeNull()
  })
  it('computes signed change', () => {
    expect(pctChange(90, 100)).toBeCloseTo(-10)
  })
})

describe('lastMonths', () => {
  it('spans year boundaries', () => {
    expect(lastMonths(3, new Date(2026, 0, 15))).toEqual(['2025-11', '2025-12', '2026-01'])
  })
})

describe('rangeStart / filterRange', () => {
  const today = new Date(2026, 11, 13) // 13 Dec 2026
  const pts = ['2025-11-30', '2026-01-31', '2026-06-30', '2026-10-31', '2026-11-30', '2026-12-10'].map((date, i) => ({ date, value: i }))

  it('computes range starts', () => {
    expect(rangeStart('1M', today)).toBe('2026-11-13')
    expect(rangeStart('3M', today)).toBe('2026-09-13')
    expect(rangeStart('YTD', today)).toBe('2026-01-01')
    expect(rangeStart('1Y', today)).toBe('2025-12-13')
    expect(rangeStart('ALL', today)).toBeNull()
  })

  it('keeps the point just before the range as baseline', () => {
    expect(filterRange(pts, '1M', today).map((p) => p.date)).toEqual(['2026-10-31', '2026-11-30', '2026-12-10'])
    expect(filterRange(pts, 'YTD', today)[0].date).toBe('2025-11-30')
    expect(filterRange(pts, 'ALL', today)).toHaveLength(6)
  })

  it('returns only the latest point when nothing falls in range', () => {
    expect(filterRange(pts.slice(0, 2), '1M', today).map((p) => p.date)).toEqual(['2026-01-31'])
  })
})
