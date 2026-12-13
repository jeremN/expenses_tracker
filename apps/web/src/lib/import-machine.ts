import { assign, fromPromise, setup } from 'xstate'
import type { ParsedRow, ParseResult } from '~/server/parsers/csv'

export type ColumnMapping = Record<string, string>
export type Duplicate = { date: string; amount: number }
export type CategorySuggestion = { description: string; categoryId: number; categoryName: string }
export type ImportResult = { imported: number; total: number }
export type ImportTransaction = { date: string; description: string; amount: number; categoryId?: number }

export interface ImportContext {
  filename: string
  content: string
  parseResult: ParseResult | null
  detectedMapping: ColumnMapping
  rows: ParsedRow[]
  duplicates: Duplicate[]
  suggestions: CategorySuggestion[]
  result: ImportResult | null
  error: unknown
}

export type ImportEvent =
  | { type: 'FILE_LOADED'; content: string; filename: string }
  | { type: 'CONFIRM_MAPPING'; mapping: ColumnMapping }
  | { type: 'IMPORT'; selectedIndices: number[] }
  | { type: 'BACK' }
  | { type: 'RESET' }

const initialContext: ImportContext = {
  filename: '',
  content: '',
  parseResult: null,
  detectedMapping: {},
  rows: [],
  duplicates: [],
  suggestions: [],
  result: null,
  error: null,
}

/** Rows the user selected, auto-categorized from suggestions (matched case-insensitively on description). */
export function buildImportTransactions(
  rows: ParsedRow[],
  selectedIndices: number[],
  suggestions: CategorySuggestion[],
): ImportTransaction[] {
  const byDescription = new Map(suggestions.map((s) => [s.description.toLowerCase(), s.categoryId]))
  return selectedIndices.map((i) => {
    const row = rows[i]
    return {
      date: row.date,
      description: row.description,
      amount: row.amount,
      categoryId: byDescription.get(row.description.toLowerCase()),
    }
  })
}

// Actors are placeholders: the page provides real implementations (server functions), tests provide fakes.
export const importMachine = setup({
  types: {
    context: {} as ImportContext,
    events: {} as ImportEvent,
  },
  actors: {
    parseFile: fromPromise<{ parseResult: ParseResult; detectedMapping: ColumnMapping }, { content: string }>(
      async () => { throw new Error('parseFile actor not provided') },
    ),
    analyzeRows: fromPromise<
      { rows: ParsedRow[]; duplicates: Duplicate[]; suggestions: CategorySuggestion[] },
      { content: string; mapping: ColumnMapping }
    >(async () => { throw new Error('analyzeRows actor not provided') }),
    importRows: fromPromise<ImportResult, { transactions: ImportTransaction[]; filename: string }>(
      async () => { throw new Error('importRows actor not provided') },
    ),
  },
  actions: {
    notifyError: (_, _params: { error: unknown }) => {},
    notifyImported: (_, _params: { result: ImportResult }) => {},
  },
}).createMachine({
  id: 'import',
  context: initialContext,
  initial: 'upload',
  on: {
    RESET: { target: '.upload', actions: assign(() => initialContext) },
  },
  states: {
    upload: {
      on: {
        FILE_LOADED: {
          target: 'parsing',
          actions: assign(({ event }) => ({ content: event.content, filename: event.filename, error: null })),
        },
      },
    },
    parsing: {
      invoke: {
        src: 'parseFile',
        input: ({ context }) => ({ content: context.content }),
        onDone: {
          target: 'mapping',
          actions: assign(({ event }) => ({
            parseResult: event.output.parseResult,
            detectedMapping: event.output.detectedMapping,
          })),
        },
        onError: {
          target: 'upload',
          actions: [
            assign(({ event }) => ({ error: event.error })),
            { type: 'notifyError', params: ({ event }) => ({ error: event.error }) },
          ],
        },
      },
    },
    mapping: {
      on: {
        CONFIRM_MAPPING: { target: 'analyzing', actions: assign({ detectedMapping: ({ event }) => event.mapping, error: null }) },
        BACK: 'upload',
      },
    },
    analyzing: {
      invoke: {
        src: 'analyzeRows',
        input: ({ context }) => ({ content: context.content, mapping: context.detectedMapping }),
        onDone: {
          target: 'preview',
          actions: assign(({ event }) => ({
            rows: event.output.rows,
            duplicates: event.output.duplicates,
            suggestions: event.output.suggestions,
          })),
        },
        onError: {
          target: 'mapping',
          actions: [
            assign(({ event }) => ({ error: event.error })),
            { type: 'notifyError', params: ({ event }) => ({ error: event.error }) },
          ],
        },
      },
    },
    preview: {
      on: {
        IMPORT: {
          target: 'importing',
          guard: ({ event }) => event.selectedIndices.length > 0,
        },
        BACK: 'mapping',
      },
    },
    importing: {
      invoke: {
        src: 'importRows',
        input: ({ context, event }) => ({
          filename: context.filename,
          transactions: buildImportTransactions(
            context.rows,
            (event as Extract<ImportEvent, { type: 'IMPORT' }>).selectedIndices,
            context.suggestions,
          ),
        }),
        onDone: {
          target: 'done',
          actions: [
            assign({ result: ({ event }) => event.output, error: null }),
            { type: 'notifyImported', params: ({ event }) => ({ result: event.output }) },
          ],
        },
        onError: {
          target: 'preview',
          actions: [
            assign(({ event }) => ({ error: event.error })),
            { type: 'notifyError', params: ({ event }) => ({ error: event.error }) },
          ],
        },
      },
    },
    done: {},
  },
})

export interface ImportServices {
  parseFile(input: { content: string }): Promise<{ parseResult: ParseResult; detectedMapping: ColumnMapping }>
  analyzeRows(input: { content: string; mapping: ColumnMapping }): Promise<{
    rows: ParsedRow[]
    duplicates: Duplicate[]
    suggestions: CategorySuggestion[]
  }>
  importRows(input: { transactions: ImportTransaction[]; filename: string }): Promise<ImportResult>
  onError(error: unknown): void
  onImported(result: ImportResult): void
}

export const createImportMachine = (services: ImportServices) =>
  importMachine.provide({
    actors: {
      parseFile: fromPromise(({ input }) => services.parseFile(input)),
      analyzeRows: fromPromise(({ input }) => services.analyzeRows(input)),
      importRows: fromPromise(({ input }) => services.importRows(input)),
    },
    actions: {
      notifyError: (_, { error }) => services.onError(error),
      notifyImported: (_, { result }) => services.onImported(result),
    },
  })

export type WizardStep = 'upload' | 'mapping' | 'preview'

/** Which wizard step a machine state belongs to (in-flight states stay on their step). */
export function wizardStep(value: string): WizardStep {
  if (value === 'mapping' || value === 'analyzing') return 'mapping'
  if (value === 'preview' || value === 'importing' || value === 'done') return 'preview'
  return 'upload'
}
