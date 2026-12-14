import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, getTransaction, updateTransactionCap, deleteTransactionCap } from '~/server/capabilities'

const param = { name: 'id', label: 'transaction' }

export const Route = createFileRoute('/api/transactions/$id')({
  server: {
    handlers: {
      GET: toApiHandler(getTransaction, { op: 'api:GET /api/transactions/$id', from: 'none', param }),
      PUT: toApiHandler(updateTransactionCap, { op: 'api:PUT /api/transactions/$id', param }),
      DELETE: toApiHandler(deleteTransactionCap, { op: 'api:DELETE /api/transactions/$id', from: 'none', param }),
    },
  },
})
