import { Data } from "effect"

// ---------------------------------------------------------------------------
// Legacy error infrastructure (consumed at response boundaries)
// ---------------------------------------------------------------------------

export const APP_ERROR_CODES = [
  'NOT_FOUND', 'INVALID_ID', 'VALIDATION', 'DUPLICATE_NAME',
  'INTERNAL', 'IMPORT_FAILED', 'EXPORT_FAILED', 'BAD_QUERY',
  'UNAUTHORIZED',
] as const

export type AppErrorCode = (typeof APP_ERROR_CODES)[number]

export interface AppErrorBody {
  error: string
  code: AppErrorCode
}

export function appError(message: string, code: AppErrorCode): AppErrorBody {
  return { error: message, code }
}

export class AppError extends Error {
  readonly code: AppErrorCode
  constructor(code: AppErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'AppError'
  }
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  if (error instanceof NotFoundError) return new AppError('NOT_FOUND', error.message)
  if (error instanceof ValidationError) return new AppError('VALIDATION', error.message)
  if (error instanceof DuplicateNameError) return new AppError('DUPLICATE_NAME', error.message)
  if (error instanceof ImportError) return new AppError('IMPORT_FAILED', error.message)
  if (error instanceof UnauthorizedError) return new AppError('UNAUTHORIZED', error.message)
  if (error instanceof Error) {
    // Drizzle wraps driver errors as "Failed query: <sql>" with the real error in `cause`.
    const root = error.cause instanceof Error ? error.cause : error
    if (root.message.includes('UNIQUE constraint failed')) {
      return new AppError('DUPLICATE_NAME', root.message)
    }
    return new AppError('INTERNAL', root.message)
  }
  return new AppError('INTERNAL', 'Unknown error')
}

const UNEXPECTED_CODES = new Set<AppErrorCode>([
  'INTERNAL', 'IMPORT_FAILED', 'EXPORT_FAILED', 'BAD_QUERY',
])

export function isUnexpectedError(code: AppErrorCode): boolean {
  return UNEXPECTED_CODES.has(code)
}

export function assertFound<T>(value: T | null | undefined, message: string): NonNullable<T> {
  if (value == null) throw new AppError('NOT_FOUND', message)
  return value as NonNullable<T>
}

// ---------------------------------------------------------------------------
// Effect tagged errors — used inside Effect programs
// ---------------------------------------------------------------------------

export class NotFoundError extends Data.TaggedError("NotFoundError")<{
  readonly message: string
}> {}

export class ValidationError extends Data.TaggedError("ValidationError")<{
  readonly message: string
}> {}

export class DuplicateNameError extends Data.TaggedError("DuplicateNameError")<{
  readonly message: string
}> {}

export class ImportError extends Data.TaggedError("ImportError")<{
  readonly message: string
}> {}

export class UnauthorizedError extends Data.TaggedError("UnauthorizedError")<{
  readonly message: string
}> {}
