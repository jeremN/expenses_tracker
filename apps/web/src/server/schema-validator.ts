import { Schema } from 'effect'

/** Drop `undefined`-valued keys at every depth: `Schema.optionalKey` accepts an absent key but not an explicit `undefined`. */
export function stripUndefined(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(stripUndefined)
  if (typeof input !== 'object' || input === null) return input
  if (Object.getPrototypeOf(input) !== Object.prototype) return input
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined) out[k] = stripUndefined(v)
  }
  return out
}

export function sv<S extends Schema.Constraint>(schema: S) {
  return (input: unknown): S["Type"] => {
    const result = Schema.decodeUnknownResult(schema as any)(stripUndefined(input))
    if (result._tag === 'Success') return result.success
    throw new Error('Validation failed')
  }
}

export function svWithId<S extends Schema.Constraint>(schema: S) {
  return (input: unknown): S["Type"] & { id: number } => {
    const obj = input as Record<string, unknown>
    const result = Schema.decodeUnknownResult(schema as any)(stripUndefined(obj))
    if (result._tag !== 'Success') throw new Error('Validation failed')
    const id = Number(obj.id)
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid id')
    return { ...(result.success as any), id }
  }
}
