import { createFileRoute } from '@tanstack/react-router'
import { Schema } from 'effect'
import { getDB } from '~/server/db'
import { getTransactions, createTransaction } from '@tracker/db'
import { createTransactionSchema, transactionTypeSchema, safeParse } from '@tracker/shared'
import { jsonResponse, errorResponse } from '~/server/api-helpers'
import { withAuthApiHandler } from '~/server/logger'

const NumericString = Schema.String.check(Schema.isPattern(/^\d+$/))

const transactionsQuerySchema = Schema.Struct({
  month: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}$/))),
  category: Schema.optionalKey(NumericString),
  type: Schema.optionalKey(transactionTypeSchema),
  search: Schema.optionalKey(Schema.String),
  limit: Schema.optionalKey(NumericString),
  offset: Schema.optionalKey(NumericString),
})

export const Route = createFileRoute('/api/transactions')({
  server: {
    handlers: {
      GET: withAuthApiHandler('api:GET /api/transactions', async ({ request }) => {
        const url = new URL(request.url)
        const parsed = safeParse(transactionsQuerySchema, {
          month: url.searchParams.get('month') ?? undefined,
          category: url.searchParams.get('category') ?? undefined,
          type: url.searchParams.get('type') ?? undefined,
          search: url.searchParams.get('search') ?? undefined,
          limit: url.searchParams.get('limit') ?? undefined,
          offset: url.searchParams.get('offset') ?? undefined,
        })
        if (!parsed.success) {
          return errorResponse(parsed.error.issues[0].message, 400, 'VALIDATION')
        }
        const db = getDB()
        const rows = await getTransactions(db, {
          month: parsed.data.month,
          categoryId: parsed.data.category ? Number(parsed.data.category) : undefined,
          type: parsed.data.type,
          search: parsed.data.search,
          limit: parsed.data.limit ? Number(parsed.data.limit) : undefined,
          offset: parsed.data.offset ? Number(parsed.data.offset) : undefined,
        })
        const transactions = rows.map((row) => ({
          ...row.transactions,
          category: row.categories,
        }))
        return jsonResponse(transactions)
      }),
      POST: withAuthApiHandler('api:POST /api/transactions', async ({ request }) => {
        const body = await request.json()
        const parsed = safeParse(createTransactionSchema, body)
        if (!parsed.success) {
          return errorResponse(parsed.error.issues[0].message, 400, 'VALIDATION')
        }
        const db = getDB()
        const transaction = await createTransaction(db, parsed.data)
        return jsonResponse(transaction, 201)
      }),
    },
  },
})
