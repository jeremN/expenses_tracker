import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listTransfers, createTransferCap } from '~/server/capabilities'
import { numParam } from '~/server/capabilities/inputs'

export const Route = createFileRoute('/api/transfers')({
  server: {
    handlers: {
      GET: toApiHandler(listTransfers, {
        op: 'api:GET /api/transfers',
        from: 'query',
        query: (sp) => ({ limit: numParam(sp, 'limit') }),
        badQuery: 'limit must be a positive integer',
      }),
      POST: toApiHandler(createTransferCap, { op: 'api:POST /api/transfers', status: 201 }),
    },
  },
})
