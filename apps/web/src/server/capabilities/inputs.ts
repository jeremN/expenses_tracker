import { Schema } from "effect"

export const PositiveInt = Schema.Number.check(Schema.isInt(), Schema.isGreaterThan(0))
export const Empty = Schema.Struct({})
export const IdInput = Schema.Struct({ id: PositiveInt })
export const MonthString = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}$/))
export const YearString = Schema.String.check(Schema.isPattern(/^\d{4}$/))

/** URLSearchParams helper: numeric value when present, `undefined` when absent (NaN when malformed so validation rejects it). */
export const numParam = (sp: URLSearchParams, key: string): number | undefined => {
  const v = sp.get(key)
  return v == null || v === "" ? undefined : Number(v)
}

export const strParam = (sp: URLSearchParams, key: string): string | undefined => sp.get(key) ?? undefined
