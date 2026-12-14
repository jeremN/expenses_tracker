import { createServerFn } from '@tanstack/react-start'
import { withServerFn } from '~/server/logger'
import { runCapability, listCategories } from '~/server/capabilities'

export const getServerCategories = createServerFn({ method: 'GET' }).handler(
  withServerFn('server-fn:getServerCategories', () => runCapability(listCategories, {})),
)
