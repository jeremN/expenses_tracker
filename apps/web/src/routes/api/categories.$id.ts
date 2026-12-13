import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, getCategory, updateCategoryCap, deleteCategoryCap } from '~/server/capabilities'

const param = { name: 'id', label: 'category' }

export const Route = createFileRoute('/api/categories/$id')({
  server: {
    handlers: {
      GET: toApiHandler(getCategory, { op: 'api:GET /api/categories/$id', from: 'none', param }),
      PUT: toApiHandler(updateCategoryCap, { op: 'api:PUT /api/categories/$id', param }),
      DELETE: toApiHandler(deleteCategoryCap, { op: 'api:DELETE /api/categories/$id', from: 'none', param }),
    },
  },
})
