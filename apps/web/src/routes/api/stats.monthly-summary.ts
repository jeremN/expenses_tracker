import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, getMonthlySummaryCap } from '~/server/capabilities'
import { strParam } from '~/server/capabilities/inputs'

export const Route = createFileRoute('/api/stats/monthly-summary')({
  server: {
    handlers: {
      GET: toApiHandler(getMonthlySummaryCap, {
        op: 'api:GET /api/stats/monthly-summary',
        from: 'query',
        query: (sp) => ({ year: strParam(sp, 'year') }),
        badQuery: 'year must be a 4-digit year (e.g., 2026)',
      }),
    },
  },
})
