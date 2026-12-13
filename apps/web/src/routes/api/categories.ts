import { createFileRoute } from '@tanstack/react-router'
import { toApiHandler, listCategories, createCategoryCap } from '~/server/capabilities'

export const Route = createFileRoute('/api/categories')({
  server: {
    handlers: {
      GET: toApiHandler(listCategories, { op: 'api:GET /api/categories', from: 'none' }),
      POST: toApiHandler(createCategoryCap, { op: 'api:POST /api/categories', status: 201 }),
    },
  },
})
