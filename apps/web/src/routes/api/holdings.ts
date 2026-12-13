import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listHoldings, createHoldingCap } from '~/server/capabilities'
import { numParam } from '~/server/capabilities/inputs'

export const Route = createFileRoute('/api/holdings')({
  server: {
    handlers: {
      GET: toApiHandler(listHoldings, {
        op: 'api:GET /api/holdings',
        from: 'query',
        query: (sp) => ({ accountId: numParam(sp, 'accountId') }),
        badQuery: 'accountId query param is required',
      }),
      POST: toApiHandler(createHoldingCap, { op: 'api:POST /api/holdings', status: 201 }),
    },
  },
})
