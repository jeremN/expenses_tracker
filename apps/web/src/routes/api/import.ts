import { createFileRoute } from '@tanstack/react-router'
import { Schema } from 'effect'
import { AppError, safeParse } from '@tracker/shared'
import { processImport } from '~/server/import-helpers'
import { errorResponse, jsonResponse } from '~/server/api-helpers'
import { withAuthApiHandler } from '~/server/logger'

const importTransactionSchema = Schema.Struct({
  date: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/)),
  description: Schema.optionalKey(Schema.String),
  amount: Schema.Number.check(Schema.isInt()),
  categoryId: Schema.optionalKey(Schema.Number.check(Schema.isInt(), Schema.isGreaterThan(0))),
})

const importPayloadSchema = Schema.Struct({
  transactions: Schema.Array(importTransactionSchema).check(Schema.isMinLength(1)),
  filename: Schema.String.check(Schema.isMinLength(1)),
})

export const Route = createFileRoute('/api/import')({
  server: {
    handlers: {
      POST: withAuthApiHandler('api:POST /api/import', async ({ request }) => {
        const body = await request.json()
        const parsed = safeParse(importPayloadSchema, body)
        if (!parsed.success) {
          return errorResponse(parsed.error.issues[0].message, 400, 'VALIDATION')
        }
        try {
          const result = await processImport({ transactions: [...parsed.data.transactions], filename: parsed.data.filename })
          return jsonResponse(result, 201)
        } catch (e) {
          // Re-throw as the specific code so the wrapper preserves the
          // IMPORT_FAILED contract (logger picks up the message text).
          if (e instanceof AppError) throw e
          throw new AppError(
            'IMPORT_FAILED',
            e instanceof Error ? `Import failed: ${e.message}` : 'Failed to import transactions',
          )
        }
      }),
    },
  },
})
