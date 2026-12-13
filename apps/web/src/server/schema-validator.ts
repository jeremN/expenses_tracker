import { Schema } from 'effect'

function stripUndefined(input: unknown): unknown {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return input
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (v !== undefined) out[k] = v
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
