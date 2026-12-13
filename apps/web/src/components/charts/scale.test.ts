import { describe, expect, it } from 'vitest'
import { lastMonths, niceTicks, pctChange } from './scale'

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
