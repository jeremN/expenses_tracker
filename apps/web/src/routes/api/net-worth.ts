import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, getNetWorth } from '~/server/capabilities'

export const Route = createFileRoute('/api/net-worth')({
  server: {
    handlers: {
      GET: toApiHandler(getNetWorth, { op: 'api:GET /api/net-worth', from: 'none' }),
    },
  },
})
