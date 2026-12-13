import type { Account, NetWorthSnapshot, AccountValuationEntry } from '@tracker/shared'

export interface AccountGroups {
  assets: Account[]
  liabilities: Account[]
}

/** Split the active accounts into assets and liabilities, each biggest-first. */
export function groupAccountsByKind(accounts: Account[]): AccountGroups {
  const active = accounts.filter((a) => a.isActive)
  const byValueDesc = (a: Account, b: Account) => b.currentValue - a.currentValue
  return {
    assets: active.filter((a) => a.kind === 'asset').sort(byValueDesc),
    liabilities: active.filter((a) => a.kind === 'liability').sort(byValueDesc),
  }
}

/**
 * Change in net worth between the two most recent snapshots. Snapshots arrive
 * date-descending (index 0 newest), so this is snapshots[0] − snapshots[1].
 * Null when there aren't two snapshots to compare.
 */
export function latestNetWorthDelta(snapshots: NetWorthSnapshot[]): number | null {
  if (snapshots.length < 2) return null
  return snapshots[0].netWorth - snapshots[1].netWorth
}

export interface ValuationWithChange extends AccountValuationEntry {
  change: number | null
}

/**
 * Annotate each valuation with its change from the chronologically previous
 * (older) one. Rows arrive newest-first, so row i is compared to row i+1; the
 * oldest row has no predecessor and gets null.
 */
export function withValuationDeltas(valuations: AccountValuationEntry[]): ValuationWithChange[] {
  return valuations.map((v, i) => ({
    ...v,
    change: i < valuations.length - 1 ? v.value - valuations[i + 1].value : null,
  }))
}

export interface ValuationSeriesPoint {
  id: number
  date: string
  value: number
}

/**
 * A chronologically-ascending series for charting an account's balance over
 * time. Valuations arrive newest-first, but a time axis needs oldest→newest,
 * so this sorts ascending by date. Non-mutating (works on a copy).
 */
export function toValuationSeries(valuations: AccountValuationEntry[]): ValuationSeriesPoint[] {
  return [...valuations]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((v) => ({ id: v.id, date: v.date, value: v.value }))
}

export type AssetClass = 'cash' | 'investments' | 'realEstate' | 'crypto' | 'vehicles' | 'other'

/** Fixed order = fixed palette slot: a class keeps its color whatever else is present. */
export const ASSET_CLASSES: AssetClass[] = ['cash', 'investments', 'realEstate', 'crypto', 'vehicles', 'other']

const CLASS_OF: Record<Account['type'], AssetClass> = {
  cash: 'cash', checking: 'cash', savings: 'cash',
  brokerage: 'investments', retirement: 'investments',
  real_estate: 'realEstate', crypto: 'crypto', vehicle: 'vehicles',
  loan: 'other', credit_card: 'other', other: 'other',
}

export interface AllocationSlice {
  key: AssetClass
  /** Index into the categorical palette (--series-N is slot + 1). */
  slot: number
  value: number
  share: number
}

/** Active assets summed by asset class, biggest first; empty classes dropped. */
export function allocationByClass(accounts: Account[]): AllocationSlice[] {
  const sums = new Map<AssetClass, number>()
  for (const a of accounts) {
    if (!a.isActive || a.kind !== 'asset' || a.currentValue <= 0) continue
    const k = CLASS_OF[a.type]
    sums.set(k, (sums.get(k) ?? 0) + a.currentValue)
  }
  const total = [...sums.values()].reduce((s, v) => s + v, 0)
  return ASSET_CLASSES.filter((k) => sums.has(k))
    .map((key) => ({ key, slot: ASSET_CLASSES.indexOf(key), value: sums.get(key)!, share: sums.get(key)! / total }))
    .sort((a, b) => b.value - a.value)
}
