import { describe, it, expect, vi } from 'vitest'
import { createActor, waitFor } from 'xstate'
import { buildImportTransactions, createImportMachine, wizardStep } from './import-machine'
import type { ParsedRow } from '~/server/parsers/csv'

const rows: ParsedRow[] = [
  { date: '2026-01-02', description: 'Coffee Shop', amount: -450, raw: {} },
  { date: '2026-01-03', description: 'Salary', amount: 300000, raw: {} },
]

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fake = () => Promise<any>

function makeActor(overrides: Partial<Record<'parse' | 'analyze' | 'import', Fake>> = {}) {
  const notifyError = vi.fn()
  const notifyImported = vi.fn()
  const importRows = vi.fn((_input: unknown) => (overrides.import ?? (async () => ({ imported: 1, total: 1 })))())
  const parse: Fake = overrides.parse ?? (async () => ({
    parseResult: { headers: ['date', 'amount'], rawRows: [], rows: [] },
    detectedMapping: { date: 'date' },
  }))
  const analyze: Fake = overrides.analyze ?? (async () => ({
    rows,
    duplicates: [],
    suggestions: [{ description: 'coffee shop', categoryId: 7, categoryName: 'Food' }],
  }))
  const machine = createImportMachine({
    parseFile: parse,
    analyzeRows: analyze,
    importRows,
    onError: notifyError,
    onImported: notifyImported,
  })
  return { actor: createActor(machine).start(), notifyError, notifyImported, importRows }
}

describe('buildImportTransactions', () => {
  it('keeps only selected rows and applies case-insensitive suggestions', () => {
    const txs = buildImportTransactions(rows, [0], [{ description: 'COFFEE SHOP', categoryId: 3, categoryName: 'Food' }])
    expect(txs).toEqual([{ date: '2026-01-02', description: 'Coffee Shop', amount: -450, categoryId: 3 }])
  })
})

describe('importMachine', () => {
  it('walks upload → mapping → preview → done', async () => {
    const { actor, notifyImported, importRows } = makeActor()
    actor.send({ type: 'FILE_LOADED', content: 'csv', filename: 'bank.csv' })
    await waitFor(actor, (s) => s.matches('mapping'))
    expect(actor.getSnapshot().context.detectedMapping).toEqual({ date: 'date' })

    actor.send({ type: 'CONFIRM_MAPPING', mapping: { date: 'Date' } })
    await waitFor(actor, (s) => s.matches('preview'))
    expect(actor.getSnapshot().context.rows).toHaveLength(2)

    actor.send({ type: 'IMPORT', selectedIndices: [0] })
    await waitFor(actor, (s) => s.matches('done'))
    expect(importRows).toHaveBeenCalledWith({
      filename: 'bank.csv',
      transactions: [{ date: '2026-01-02', description: 'Coffee Shop', amount: -450, categoryId: 7 }],
    })
    expect(notifyImported).toHaveBeenCalledWith({ imported: 1, total: 1 })
  })

  it('returns to upload and notifies when parsing fails', async () => {
    const boom = new Error('bad csv')
    const { actor, notifyError } = makeActor({ parse: async () => { throw boom } })
    actor.send({ type: 'FILE_LOADED', content: 'x', filename: 'x.csv' })
    await waitFor(actor, (s) => s.matches('upload') && s.context.error !== null)
    expect(notifyError).toHaveBeenCalledWith(boom)
  })

  it('stays on preview with the error when the import fails, so the user can retry', async () => {
    const { actor, notifyError } = makeActor({ import: async () => { throw new Error('IMPORT_FAILED') } })
    actor.send({ type: 'FILE_LOADED', content: 'csv', filename: 'bank.csv' })
    await waitFor(actor, (s) => s.matches('mapping'))
    actor.send({ type: 'CONFIRM_MAPPING', mapping: {} })
    await waitFor(actor, (s) => s.matches('preview'))
    actor.send({ type: 'IMPORT', selectedIndices: [1] })
    await waitFor(actor, (s) => s.matches('preview') && s.context.error !== null)
    expect(notifyError).toHaveBeenCalledTimes(1)
    expect(actor.getSnapshot().context.rows).toHaveLength(2)
  })

  it('ignores an empty selection and supports BACK and RESET', async () => {
    const { actor } = makeActor()
    actor.send({ type: 'FILE_LOADED', content: 'csv', filename: 'bank.csv' })
    await waitFor(actor, (s) => s.matches('mapping'))
    actor.send({ type: 'CONFIRM_MAPPING', mapping: {} })
    await waitFor(actor, (s) => s.matches('preview'))
    actor.send({ type: 'IMPORT', selectedIndices: [] })
    expect(actor.getSnapshot().matches('preview')).toBe(true)
    actor.send({ type: 'BACK' })
    expect(actor.getSnapshot().matches('mapping')).toBe(true)
    actor.send({ type: 'RESET' })
    expect(actor.getSnapshot().matches('upload')).toBe(true)
    expect(actor.getSnapshot().context.filename).toBe('')
  })
})

describe('wizardStep', () => {
  it('keeps in-flight states on their step', () => {
    expect(wizardStep('parsing')).toBe('upload')
    expect(wizardStep('analyzing')).toBe('mapping')
    expect(wizardStep('importing')).toBe('preview')
  })
})
