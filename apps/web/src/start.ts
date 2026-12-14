import { createCsrfMiddleware, createStart } from '@tanstack/react-start'
import { createSerializationAdapter } from '@tanstack/react-router'
import { AppError, type AppErrorCode } from '@tracker/shared'

// TanStack's default error serializer keeps only `message`; this keeps the
// stable `code` that translateApiError maps to a localized message.
const appErrorAdapter = createSerializationAdapter({
  key: 'app-error',
  test: (value): value is AppError => value instanceof AppError,
  toSerializable: (error) => ({ code: error.code, message: error.message }),
  fromSerializable: ({ code, message }: { code: AppErrorCode; message: string }) => new AppError(code, message),
})

// Defining a start instance replaces Start's default request middleware, which
// includes CSRF protection for server functions — so it is re-added explicitly.
const csrfMiddleware = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' })

export const startInstance = createStart(() => ({
  serializationAdapters: [appErrorAdapter],
  requestMiddleware: [csrfMiddleware],
}))
