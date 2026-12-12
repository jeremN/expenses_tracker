import { Schema } from 'effect'
import type { FieldValues, Resolver, ResolverResult } from 'react-hook-form'
import { useTranslation } from '~/i18n'

export function useSchemaResolver<T extends FieldValues>(
  schema: Schema.Constraint & { readonly Type: T },
): Resolver<T> {
  const { t } = useTranslation()
  return (values): ResolverResult<T> => {
    const result = Schema.decodeUnknownResult(schema as any)(values)
    if (result._tag === 'Success') {
      return { values: result.success as T, errors: {} } as ResolverResult<T>
    }
    const errors: Record<string, any> = {}
    collectErrors(result.failure.issue, [], errors, t)
    return { values: {} as any, errors } as ResolverResult<T>
  }
}

function collectErrors(
  issue: any,
  path: string[],
  out: Record<string, any>,
  t: (key: string) => string,
): void {
  if (issue._tag === 'Pointer') {
    const key = issue.path?.key ?? issue.path?.index
    collectErrors(issue.issue, key != null ? [...path, String(key)] : path, out, t)
  } else if (issue._tag === 'Composite') {
    for (const sub of issue.issues ?? []) {
      collectErrors(sub, path, out, t)
    }
  } else if (path.length > 0) {
    const raw: string = issue.message ?? issue.description ?? 'Invalid value'
    const message = raw.startsWith('error.') ? t(raw) : raw
    let current = out
    for (let i = 0; i < path.length - 1; i++) {
      if (!current[path[i]]) current[path[i]] = {}
      current = current[path[i]]
    }
    const last = path[path.length - 1]
    if (!current[last]) {
      current[last] = { type: 'validation', message }
    }
  }
}
