import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listTransactions, createTransactionCap } from '~/server/capabilities'
import { numParam, strParam } from '~/server/capabilities/inputs'

export const Route = createFileRoute('/api/transactions')({
  server: {
    handlers: {
      GET: toApiHandler(listTransactions, {
        op: 'api:GET /api/transactions',
        from: 'query',
        query: (sp) => ({
          month: strParam(sp, 'month'),
          categoryId: numParam(sp, 'category'),
          type: strParam(sp, 'type'),
          search: strParam(sp, 'search'),
          minAmount: numParam(sp, 'minAmount'),
          maxAmount: numParam(sp, 'maxAmount'),
          limit: numParam(sp, 'limit'),
          offset: numParam(sp, 'offset'),
        }),
      }),
      POST: toApiHandler(createTransactionCap, { op: 'api:POST /api/transactions', status: 201 }),
    },
  },
})
