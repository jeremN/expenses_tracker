import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, getCategoryBreakdownCap } from '~/server/capabilities'
import { strParam } from '~/server/capabilities/inputs'

export const Route = createFileRoute('/api/stats/category-breakdown')({
  server: {
    handlers: {
      GET: toApiHandler(getCategoryBreakdownCap, {
        op: 'api:GET /api/stats/category-breakdown',
        from: 'query',
        query: (sp) => ({ month: strParam(sp, 'month') }),
        badQuery: 'month must be YYYY-MM format (e.g., 2026-01)',
      }),
    },
  },
})
