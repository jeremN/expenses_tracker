import { useState } from 'react'
import { createFileRoute, useRouter, Link } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { Schema } from 'effect'
import { createNetWorthSnapshotSchema } from '@tracker/shared'
import type { Account, NetWorthSnapshot } from '@tracker/shared'
import { CameraIcon, Trash2, Settings2 } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { Amount } from '~/components/ui/amount'
import { Skeleton } from '~/components/ui/skeleton'
import { RouteError } from '~/components/route-error'
import { NetWorthChart } from '~/components/net-worth/net-worth-chart'
import { AllocationBar } from '~/components/net-worth/allocation-bar'
import { PrivacyToggle } from '~/components/privacy-toggle'
import { groupAccountsByKind, latestNetWorthDelta } from '~/lib/net-worth.helpers'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { toast } from 'sonner'
import { translateApiError } from '~/i18n/errors'
import { withServerFn } from '~/server/logger'
import { runCapability, getNetWorth, listNetWorthSnapshots, createNetWorthSnapshotCap, deleteNetWorthSnapshotCap } from '~/server/capabilities'
import { sv } from '~/server/schema-validator'
import { PageHeader, headerActionClass } from '~/components/layout/page-header'

// --- Server Functions ---

const getServerNetWorth = createServerFn({ method: 'GET' }).handler(
  withServerFn('server-fn:getServerNetWorth', async () => {
    const [summary, snapshots] = await Promise.all([
      runCapability(getNetWorth, {}),
      runCapability(listNetWorthSnapshots, {}),
    ])
    return { ...summary, snapshots }
  }),
)

const createServerSnapshot = createServerFn({ method: 'POST' })
  .validator(sv(createNetWorthSnapshotSchema))
  .handler(withServerFn('server-fn:createServerNetWorthSnapshot', ({ data }) => runCapability(createNetWorthSnapshotCap, data)))

const deleteServerSnapshot = createServerFn({ method: 'POST' })
  .validator(sv(Schema.Struct({ id: Schema.Number })))
  .handler(withServerFn('server-fn:deleteServerNetWorthSnapshot', ({ data }) => runCapability(deleteNetWorthSnapshotCap, data)))

// --- Route ---

export const Route = createFileRoute('/net-worth')({
  loader: () => getServerNetWorth(),
  component: NetWorthPage,
  pendingComponent: NetWorthSkeleton,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

interface NetWorthData {
  totalAssets: number
  totalLiabilities: number
  netWorth: number
  accounts: Account[]
  snapshots: NetWorthSnapshot[]
}

function NetWorthSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Skeleton className="h-8 w-40" />
          <Skeleton className="mt-2 h-4 w-56" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <Skeleton className="h-32" />
      <Skeleton className="h-64" />
    </div>
  )
}

function NetWorthPage() {
  const { t } = useTranslation()
  const { formatMoney, formatDate } = useFormat()
  const data = Route.useLoaderData() as NetWorthData
  const router = useRouter()
  const [isBusy, setIsBusy] = useState(false)

  const { assets, liabilities } = groupAccountsByKind(data.accounts)
  const delta = latestNetWorthDelta(data.snapshots)

  async function handleSnapshot() {
    setIsBusy(true)
    try {
      await createServerSnapshot({ data: {} })
      toast.success(t('netWorth.snapshotTaken'))
      router.invalidate()
    } catch (error) {
      console.error('Failed to take net worth snapshot:', error)
      toast.error(translateApiError(error, t))
    } finally {
      setIsBusy(false)
    }
  }

  async function handleDeleteSnapshot(id: number) {
    setIsBusy(true)
    try {
      await deleteServerSnapshot({ data: { id } })
      toast.success(t('toast.deleted'))
      router.invalidate()
    } catch (error) {
      console.error('Failed to delete net worth snapshot:', error)
      toast.error(translateApiError(error, t))
    } finally {
      setIsBusy(false)
    }
  }

  const hasAccounts = data.accounts.some((a) => a.isActive)

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <PageHeader
        title={t('netWorth.title')}
        subtitle={t('netWorth.subtitle')}
        actions={
          <>
        <div className="flex items-center gap-2">
          <PrivacyToggle className="md:hidden" />
          <Button className={headerActionClass} variant="outline" asChild>
            <Link to="/accounts">
              <Settings2 className="h-4 w-4" />
              <span className="max-sm:sr-only">{t('netWorth.manageAccounts')}</span>
            </Link>
          </Button>
          <Button className={headerActionClass} onClick={handleSnapshot} disabled={isBusy || !hasAccounts}>
            <CameraIcon className="h-4 w-4" />
            <span className="max-sm:sr-only">{t('netWorth.snapshotNow')}</span>
          </Button>
        </div>
          </>
        }
      />

      {/* Hero summary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-medium">{t('netWorth.current')}</CardTitle>
        </CardHeader>
        <CardContent>
          {hasAccounts ? (
            <div className="grid grid-cols-2 items-baseline gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-10">
              <Amount
                cents={data.netWorth}
                tone="neutral"
                sign={data.netWorth < 0}
                animate
                className="col-span-2 text-[2.5rem] leading-tight font-bold tracking-tight proportional-nums sm:text-5xl"
              />
              <div>
                <p className="text-sm text-muted-foreground">{t('netWorth.assets')}</p>
                <Amount cents={data.totalAssets} tone="neutral" className="text-xl font-semibold" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t('netWorth.liabilities')}</p>
                <Amount cents={data.totalLiabilities} tone="neutral" className="text-xl font-semibold" />
              </div>
              {delta !== null && (
                <div>
                  <p className="text-sm text-muted-foreground">{t('netWorth.sinceLast')}</p>
                  <Amount cents={delta} tone="signed" className="text-xl font-semibold" />
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-start gap-3">
              <p className="text-muted-foreground">{t('netWorth.empty')}</p>
              <Button asChild>
                <Link to="/accounts">{t('netWorth.addAccount')}</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Trend */}
      <NetWorthChart snapshots={data.snapshots} />

      {/* Allocation */}
      {hasAccounts && <AllocationBar accounts={data.accounts} />}

      {/* Breakdown */}
      {hasAccounts && (
        <div className="grid gap-6 md:grid-cols-2">
          <AccountColumn title={t('netWorth.assets')} accounts={assets} formatMoney={formatMoney} typeLabel={(ty) => t(`accounts.type.${ty}`)} />
          <AccountColumn title={t('netWorth.liabilities')} accounts={liabilities} formatMoney={formatMoney} typeLabel={(ty) => t(`accounts.type.${ty}`)} />
        </div>
      )}

      {/* Snapshot history */}
      {data.snapshots.length > 0 && (
        <div>
          <h2 className="mb-2 px-1 text-headline">{t('netWorth.history')}</h2>
          <Card className="divide-y divide-border overflow-hidden">
            {data.snapshots.map((s) => (
              <div key={s.id} className="flex min-h-12 items-center justify-between py-1 pr-1 pl-4">
                <span className="text-sm text-muted-foreground">{formatDate(s.date)}</span>
                <div className="flex items-center gap-1">
                  <Amount cents={s.netWorth} tone="neutral" sign={s.netWorth < 0} className="text-sm font-semibold" />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteSnapshot(s.id)}
                    disabled={isBusy}
                    aria-label={t('netWorth.deleteSnapshot', { date: s.date })}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  )
}

function AccountColumn({
  title, accounts, formatMoney, typeLabel,
}: {
  title: string
  accounts: Account[]
  formatMoney: (cents: number) => string
  typeLabel: (type: Account['type']) => string
}) {
  if (accounts.length === 0) return null
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{title}</h3>
      <Card className="divide-y divide-border overflow-hidden">
        {accounts.map((a) => (
          <div key={a.id} className="flex items-center justify-between px-4 py-2.5">
            <span className="flex items-center gap-2 truncate text-sm">
              {a.color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: a.color }} />}
              <span className="truncate font-medium">{a.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{typeLabel(a.type)}</span>
            </span>
            <span className="shrink-0 text-sm tabular-nums">{formatMoney(a.currentValue)}</span>
          </div>
        ))}
      </Card>
    </div>
  )
}
