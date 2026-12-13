import type { Account } from '@tracker/shared'
import { allocationByClass } from '~/lib/net-worth.helpers'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { ChartTable } from '~/components/charts/column-chart'

const pct = (share: number) => `${Math.round(share * 100)}%`

/**
 * Where the assets sit, by class: one tall segmented bar (parts of a whole,
 * ≤6 slots, each class on a fixed palette slot), share printed inside a
 * segment when it is wide enough, a legend with values below, and a table.
 */
export function AllocationBar({ accounts }: { accounts: Account[] }) {
  const { t } = useTranslation()
  const { formatMoney } = useFormat()
  const slices = allocationByClass(accounts)
  if (slices.length === 0) return null

  const top = slices[0]

  return (
    <section className="rounded-2xl bg-card p-4 sm:p-6" aria-labelledby="allocation-title">
      <h2 id="allocation-title" className="text-headline">{t('netWorth.allocation.title')}</h2>
      <p className="mt-0.5 text-footnote text-muted-foreground">
        {t('netWorth.allocation.headline', { share: pct(top.share), name: t(`netWorth.class.${top.key}`) })}
      </p>

      <div className="mt-4 flex h-7 gap-0.5 overflow-hidden rounded-lg" role="img" aria-label={slices.map((s) => `${t(`netWorth.class.${s.key}`)} ${pct(s.share)}`).join(', ')}>
        {slices.map((s) => (
          <div
            key={s.key}
            className="flex min-w-1 items-center justify-center first:rounded-l-lg last:rounded-r-lg"
            style={{ width: `${s.share * 100}%`, backgroundColor: `var(--series-${s.slot + 1})` }}
          >
            {s.share >= 0.12 && <span className="text-caption font-semibold text-white tabular-nums [text-shadow:0_0_2px_rgb(0_0_0/.35)]">{pct(s.share)}</span>}
          </div>
        ))}
      </div>

      <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: `var(--series-${s.slot + 1})` }} aria-hidden />
            <span className="flex-1 truncate">{t(`netWorth.class.${s.key}`)}</span>
            <span className="text-muted-foreground tabular-nums">{pct(s.share)}</span>
            <span className="w-24 text-right font-medium tabular-nums">{formatMoney(s.value)}</span>
          </li>
        ))}
      </ul>

      <ChartTable
        caption={t('chart.table')}
        columns={[t('netWorth.allocation.value'), t('netWorth.allocation.share')]}
        rows={slices.map((s) => ({ key: s.key, label: t(`netWorth.class.${s.key}`), values: [formatMoney(s.value), pct(s.share)] }))}
      />
    </section>
  )
}
