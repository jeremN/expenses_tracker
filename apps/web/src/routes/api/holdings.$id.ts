import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, updateHoldingCap, deleteHoldingCap } from '~/server/capabilities'

const param = { name: 'id', label: 'holding' }

export const Route = createFileRoute('/api/holdings/$id')({
  server: {
    handlers: {
      PUT: toApiHandler(updateHoldingCap, { op: 'api:PUT /api/holdings/$id', param }),
      DELETE: toApiHandler(deleteHoldingCap, { op: 'api:DELETE /api/holdings/$id', from: 'none', param }),
    },
  },
})
