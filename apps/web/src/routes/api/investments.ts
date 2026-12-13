import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listInvestmentSnapshots, createInvestmentSnapshotCap } from '~/server/capabilities'
import { strParam } from '~/server/capabilities/inputs'

export const Route = createFileRoute('/api/investments')({
  server: {
    handlers: {
      GET: toApiHandler(listInvestmentSnapshots, {
        op: 'api:GET /api/investments',
        from: 'query',
        query: (sp) => ({ from: strParam(sp, 'from'), to: strParam(sp, 'to') }),
      }),
      POST: toApiHandler(createInvestmentSnapshotCap, { op: 'api:POST /api/investments', status: 201 }),
    },
  },
})
