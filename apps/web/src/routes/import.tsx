import { useEffect, useRef, useState } from 'react'
import { useMachine } from '@xstate/react'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { Schema } from 'effect'
import { AppError } from '@tracker/shared'
import { FileUpload } from '~/components/import/file-upload'
import { ColumnMapper } from '~/components/import/column-mapper'
import { PreviewTable } from '~/components/import/preview-table'
import { Check, Upload, Columns, Eye } from 'lucide-react'
import { cn } from '~/lib/utils'
import { RouteError } from '~/components/route-error'
import { MAX_IMPORT_ROWS } from '~/server/import-helpers'
import { useTranslation } from '~/i18n'
import { toast } from 'sonner'
import { translateApiError } from '~/i18n/errors'
import { withServerFn } from '~/server/logger'
import { sv } from '~/server/schema-validator'
import { createImportMachine, wizardStep } from '~/lib/import-machine'
import {
  runCapability,
  findDuplicateTransactions,
  suggestCategoriesCap,
  importTransactionsCap,
} from '~/server/capabilities'
import { PageHeader } from '~/components/layout/page-header'

// --- Server Functions ---

// Server-side cap (defense in depth — the client already enforces 10MB).
const MAX_FILE_BYTES = 10 * 1024 * 1024

const parseFileSchema = Schema.Struct({
  content: Schema.String.check(Schema.isMaxLength(MAX_FILE_BYTES)),
  mapping: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
})

const parseFile = createServerFn({ method: 'POST' })
  .validator(sv(parseFileSchema))
  .handler(withServerFn('server-fn:parseFile', async ({ data }) => {
    try {
      const { parseCSV } = await import('~/server/parsers/csv')
      return parseCSV(data.content, data.mapping as Record<string, string> | undefined)
    } catch (e) {
      if (e instanceof AppError) throw e
      throw new AppError(
        'IMPORT_FAILED',
        e instanceof Error ? `CSV parse failed: ${e.message}` : 'Failed to parse CSV',
      )
    }
  }))

const detectColumnsSchema = Schema.Struct({
  headers: Schema.Array(Schema.String).check(Schema.isMaxLength(200)),
})

const detectFileColumns = createServerFn({ method: 'POST' })
  .validator(sv(detectColumnsSchema))
  .handler(withServerFn('server-fn:detectFileColumns', async ({ data }) => {
    const { detectColumns } = await import('~/server/parsers/csv')
    return detectColumns([...data.headers])
  }))

const checkDuplicatesSchema = Schema.Struct({
  rows: Schema.Array(
    Schema.Struct({
      date: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/)),
      amount: Schema.Number.check(Schema.isInt()),
    }),
  ).check(Schema.isMaxLength(MAX_IMPORT_ROWS)),
})

const checkDuplicates = createServerFn({ method: 'POST' })
  .validator(sv(checkDuplicatesSchema))
  .handler(withServerFn('server-fn:checkDuplicates', ({ data }) => runCapability(findDuplicateTransactions, data)))

const suggestCategoriesSchema = Schema.Struct({
  descriptions: Schema.Array(Schema.String).check(Schema.isMaxLength(MAX_IMPORT_ROWS)),
})

const suggestCategories = createServerFn({ method: 'POST' })
  .validator(sv(suggestCategoriesSchema))
  .handler(withServerFn('server-fn:suggestCategories', ({ data }) => runCapability(suggestCategoriesCap, data)))

const importTransactionsSchema = Schema.Struct({
  transactions: Schema.Array(
    Schema.Struct({
      date: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/)),
      description: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(500))),
      amount: Schema.Number.check(Schema.isInt()),
      categoryId: Schema.optionalKey(Schema.Number.check(Schema.isInt(), Schema.isGreaterThan(0))),
    }),
  ).check(Schema.isMaxLength(MAX_IMPORT_ROWS)),
  filename: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(255)),
})

const importTransactions = createServerFn({ method: 'POST' })
  .validator(sv(importTransactionsSchema))
  .handler(withServerFn('server-fn:importTransactions', ({ data }) => runCapability(importTransactionsCap, data)))

// --- Route ---

export const Route = createFileRoute('/import')({
  component: ImportPage,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

// --- Step indicator ---

type Step = 'upload' | 'mapping' | 'preview'

const STEPS: { key: Step; labelKey: string; icon: typeof Upload }[] = [
  { key: 'upload', labelKey: 'import.step.upload', icon: Upload },
  { key: 'mapping', labelKey: 'import.step.mapping', icon: Columns },
  { key: 'preview', labelKey: 'import.step.preview', icon: Eye },
]

function StepIndicator({ current }: { current: Step }) {
  const { t } = useTranslation()
  const currentIndex = STEPS.findIndex((s) => s.key === current)

  return (
    <ol className="flex flex-wrap items-center gap-2" aria-label={t('import.steps')}>
      {STEPS.map((step, i) => {
        const Icon = step.icon
        const isComplete = i < currentIndex
        const isCurrent = i === currentIndex

        return (
          <li key={step.key} className="flex items-center gap-2" aria-current={isCurrent ? 'step' : undefined}>
            {i > 0 && (
              <div
                aria-hidden
                className={cn(
                  'h-px w-4 sm:w-8',
                  i <= currentIndex ? 'bg-primary' : 'bg-muted-foreground/25',
                )}
              />
            )}
            <div
              className={cn(
                'flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                isCurrent && 'bg-primary-solid text-primary-foreground',
                isComplete && 'bg-primary/10 text-primary',
                !isCurrent && !isComplete && 'bg-muted text-muted-foreground',
              )}
            >
              {isComplete ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Icon className="h-3.5 w-3.5" />
              )}
              <span className={cn(!isCurrent && 'max-sm:sr-only')}>{t(step.labelKey)}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// --- Page Component ---

function ImportPage() {
  const { t } = useTranslation()

  // Notifications read the latest `t` so a locale switch mid-wizard is honored.
  const tRef = useRef(t)
  useEffect(() => { tRef.current = t }, [t])

  const [machine] = useState(() =>
    createImportMachine({
      async parseFile({ content }) {
        // Parse without a mapping to get headers + raw rows, then auto-detect columns.
        const parseResult = await parseFile({ data: { content } })
        const detectedMapping = await detectFileColumns({ data: { headers: parseResult.headers } })
        return { parseResult, detectedMapping }
      },
      async analyzeRows({ content, mapping }) {
        const { rows } = await parseFile({ data: { content, mapping } })
        const [duplicates, suggestions] = await Promise.all([
          checkDuplicates({ data: { rows: rows.map((r) => ({ date: r.date, amount: r.amount })) } }),
          suggestCategories({ data: { descriptions: rows.map((r) => r.description).filter((d) => d.length > 0) } }),
        ])
        return { rows, duplicates, suggestions }
      },
      importRows: (input) => importTransactions({ data: input }),
      onError(error) {
        console.error('Import step failed:', error)
        toast.error(translateApiError(error, tRef.current))
      },
      onImported: () => toast.success(tRef.current('toast.imported')),
    }),
  )
  const [state, send] = useMachine(machine)

  const {
    filename,
    parseResult,
    detectedMapping,
    rows: parsedRows,
    duplicates,
    suggestions: categorySuggestions,
  } = state.context
  const step = wizardStep(String(state.value))
  const isLoading = state.matches('parsing') || state.matches('analyzing')
  const isImporting = state.matches('importing')
  const importResult = state.matches('done') ? state.context.result : null

  const handleFileLoaded = (content: string, name: string) => send({ type: 'FILE_LOADED', content, filename: name })
  const handleMappingConfirm = (mapping: Record<string, string>) => send({ type: 'CONFIRM_MAPPING', mapping })
  const handleImport = (selectedIndices: number[]) => send({ type: 'IMPORT', selectedIndices })
  const handleReset = () => send({ type: 'RESET' })
  const handleBack = () => send({ type: 'BACK' })

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader title={t('import.title')} subtitle={t('import.subtitle')} />

      {/* Success state */}
      {importResult ? (
        <div className="section-rule py-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-income-subtle">
            <Check className="h-6 w-6 text-income" />
          </div>
          <h2 className="text-headline">{t('import.complete.title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('import.result', {
              imported: importResult.imported,
              total: importResult.total,
              filename,
            })}
          </p>
          <button
            onClick={handleReset}
            className="mt-4 text-sm font-medium text-primary hover:underline"
          >
            {t('import.complete.again')}
          </button>
        </div>
      ) : (
        <>
          {/* Step indicator */}
          <StepIndicator current={step} />

          {/* Step content */}
          {step === 'upload' && (
            <FileUpload onFileLoaded={handleFileLoaded} isLoading={isLoading} />
          )}

          {step === 'mapping' && parseResult && (
            <ColumnMapper
              headers={parseResult.headers}
              sampleRows={parseResult.rawRows}
              detectedMapping={detectedMapping}
              onConfirm={handleMappingConfirm}
              onBack={handleBack}
            />
          )}

          {step === 'preview' && (
            <PreviewTable
              rows={parsedRows}
              duplicates={duplicates}
              categorySuggestions={categorySuggestions}
              onImport={handleImport}
              onBack={handleBack}
              isImporting={isImporting}
            />
          )}
        </>
      )}
    </div>
  )
}
