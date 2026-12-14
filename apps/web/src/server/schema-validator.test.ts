import { describe, it, expect } from 'vitest'
import { Schema } from 'effect'
import { stripUndefined, sv } from './schema-validator'

const Row = Schema.Struct({ date: Schema.String, categoryId: Schema.optionalKey(Schema.Number) })
const Payload = Schema.Struct({ rows: Schema.Array(Row), note: Schema.optionalKey(Schema.String) })

describe('stripUndefined', () => {
  it('removes undefined keys at every depth, keeping null and arrays', () => {
    expect(stripUndefined({ a: undefined, b: null, c: [{ d: undefined, e: 1 }] })).toEqual({ b: null, c: [{ e: 1 }] })
  })
})

describe('sv', () => {
  it('accepts explicit undefined for optional keys inside nested arrays', () => {
    const parse = sv(Payload)
    expect(parse({ rows: [{ date: '2026-01-01', categoryId: undefined }], note: undefined })).toEqual({
      rows: [{ date: '2026-01-01' }],
    })
  })
  it('still rejects invalid values', () => {
    expect(() => sv(Payload)({ rows: [{ date: 1 }] })).toThrow('Validation failed')
  })
})
