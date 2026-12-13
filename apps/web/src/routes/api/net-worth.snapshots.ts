import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listNetWorthSnapshots, createNetWorthSnapshotCap } from '~/server/capabilities'
import { strParam } from '~/server/capabilities/inputs'

export const Route = createFileRoute('/api/net-worth/snapshots')({
  server: {
    handlers: {
      GET: toApiHandler(listNetWorthSnapshots, {
        op: 'api:GET /api/net-worth/snapshots',
        from: 'query',
        query: (sp) => ({ from: strParam(sp, 'from'), to: strParam(sp, 'to') }),
      }),
      // Upsert (per-day), so 200 rather than 201.
      POST: toApiHandler(createNetWorthSnapshotCap, { op: 'api:POST /api/net-worth/snapshots', optionalBody: true }),
    },
  },
})
