import { Fragment, useState } from 'react'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { ArrowUpRight, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '~/components/ui/button'
import { Skeleton } from '~/components/ui/skeleton'
import { RouteError } from '~/components/route-error'
import { PageHeader } from '~/components/layout/page-header'
import { useLocale, useTranslation } from '~/i18n'
import { LOCALE_TAGS, useFormat } from '~/lib/format'
import { cn } from '~/lib/utils'
import { translateApiError } from '~/i18n/errors'
import { withServerFn } from '~/server/logger'
import { runCapability, getGazetteCap, runGazetteCap, type CapabilityOutput } from '~/server/capabilities'

// --- Server ---

const getGazette = createServerFn({ method: 'GET' }).handler(
  withServerFn('server-fn:getGazette', () => runCapability(getGazetteCap, {})),
)

const checkNow = createServerFn({ method: 'POST' }).handler(
  withServerFn('server-fn:runGazette', () => runCapability(runGazetteCap, {})),
)

type Gazette = CapabilityOutput<typeof getGazetteCap>
type Article = Gazette['articles'][number]

// --- Route ---

export const Route = createFileRoute('/gazette')({
  loader: () => getGazette(),
  component: GazettePage,
  pendingComponent: () => (
    <div className="mx-auto max-w-2xl space-y-6">
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-40" />
      <Skeleton className="h-64" />
    </div>
  ),
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

// --- Helpers ---

function usePct() {
  const { locale } = useLocale()
  const fmt = new Intl.NumberFormat(LOCALE_TAGS[locale], { maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: 'exceptZero' })
  // Typographic minus, like the rest of the money pages.
  return (pct: number) => `${fmt.format(pct).replace('-', '−')}\u00a0%`
}

const moveTone = (pct: number) => (pct > 0 ? 'text-income' : pct < 0 ? 'text-expense' : 'text-muted-foreground')

/** Body paragraphs with [n] turned into links to the article's numbered sources. */
function ArticleBody({ article }: { article: Article }) {
  return (
    <div className="space-y-3 text-[1.0625rem] leading-relaxed text-pretty">
      {article.body.split(/\n\s*\n/).map((para, i) => (
        <p key={i}>
          {para.split(/(\[\d+\])/).map((part, j) => {
            const m = part.match(/^\[(\d+)\]$/)
            if (!m) return <Fragment key={j}>{part}</Fragment>
            const n = Number(m[1])
            if (!article.sources[n - 1]) return null
            return (
              <sup key={j}>
                <a href={`#src-${article.id}-${n}`} className="px-0.5 font-semibold text-primary">
                  {n}
                </a>
              </sup>
            )
          })}
        </p>
      ))}
    </div>
  )
}

function Sources({ article }: { article: Article }) {
  const { t } = useTranslation()
  if (article.sources.length === 0) return null
  return (
    <div className="mt-4">
      <h3 className="text-footnote font-semibold text-muted-foreground">{t('gazette.sources')}</h3>
      <ol className="mt-1 space-y-1">
        {article.sources.map((s, i) => (
          <li key={s.url} id={`src-${article.id}-${i + 1}`} className="flex gap-2 text-footnote">
            <span className="w-4 shrink-0 text-right text-muted-foreground tabular-nums">{i + 1}.</span>
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="group min-w-0">
              <span className="underline decoration-border underline-offset-2 group-hover:decoration-current">{s.title}</span>
              {s.publisher && <span className="text-muted-foreground"> · {s.publisher}</span>}
              <ArrowUpRight aria-hidden className="ml-0.5 inline h-3 w-3 text-muted-foreground" />
              <span className="sr-only"> {t('gazette.opensInNewTab')}</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Meta({ article }: { article: Article }) {
  const { t } = useTranslation()
  const { formatDate, formatMoneyCompact } = useFormat()
  const pct = usePct()
  const impact = article.positionValue ? Math.round((article.positionValue * article.changePct) / (100 + article.changePct)) : null
  return (
    <p className="text-footnote text-muted-foreground">
      {formatDate(article.date)} · <span className="font-semibold text-foreground">{article.symbol}</span>{' '}
      <span className={cn('font-semibold tabular-nums', moveTone(article.changePct))}>{pct(article.changePct)}</span>
      {impact != null && impact !== 0 && (
        <>
          {' · '}
          {t(impact > 0 ? 'gazette.impact.up' : 'gazette.impact.down', { amount: formatMoneyCompact(Math.abs(impact)) })}
        </>
      )}
    </p>
  )
}

// --- Page ---

function GazettePage() {
  const data = Route.useLoaderData() as Gazette
  const router = useRouter()
  const { t } = useTranslation()
  const { formatDate } = useFormat()
  const { locale } = useLocale()
  const pct = usePct()
  const [running, setRunning] = useState(false)

  const [lead, ...rest] = data.articles
  const price = (value: number, currency: string | null) =>
    currency && /^[A-Z]{3}$/.test(currency)
      ? new Intl.NumberFormat(LOCALE_TAGS[locale], { style: 'currency', currency }).format(value)
      : new Intl.NumberFormat(LOCALE_TAGS[locale], { maximumFractionDigits: 4 }).format(value)

  async function onCheck() {
    setRunning(true)
    try {
      const r = await checkNow()
      if (r.status === 'not_configured') toast.error(t('gazette.check.notConfigured'))
      else if (r.status === 'no_tickers') toast.info(t('gazette.check.noTickers'))
      else if (r.written.length > 0) toast.success(t(r.written.length === 1 ? 'gazette.check.written.one' : 'gazette.check.written.many', { n: r.written.length }))
      else if (r.errors.length > 0) toast.error(r.errors[0])
      else toast.success(t(r.moves > 0 ? 'gazette.check.upToDate' : 'gazette.check.calm', { pct: data.config.movePct }))
      if (r.skippedTickers > 0) toast.info(t(r.skippedTickers === 1 ? 'gazette.check.skipped.one' : 'gazette.check.skipped.many', { n: r.skippedTickers }))
      await router.invalidate()
    } catch (error) {
      toast.error(translateApiError(error, t))
    } finally {
      setRunning(false)
    }
  }

  const ready = data.config.marketData && data.tickers.length > 0

  return (
    <article className="mx-auto max-w-2xl">
      <PageHeader
        title={t('gazette.title')}
        subtitle={t('gazette.subtitle', { pct: data.config.movePct })}
        actions={
          ready ? (
            <Button variant="outline" onClick={onCheck} disabled={running}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {t('gazette.check.button')}
            </Button>
          ) : undefined
        }
      />

      {!data.config.marketData && (
        <section className="section-rule pt-3 pb-6" aria-labelledby="gz-setup">
          <h2 id="gz-setup" className="text-headline">{t('gazette.setup.title')}</h2>
          <p className="mt-1 text-[0.9375rem] text-pretty">{t('gazette.setup.body')}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[0.9375rem]">
            <li>
              <code className="text-footnote">TWELVE_DATA_API_KEY</code> · {t('gazette.setup.market')}
            </li>
            <li>
              <code className="text-footnote">ANTHROPIC_API_KEY</code> · {t('gazette.setup.writer')}
            </li>
          </ul>
        </section>
      )}

      {data.config.marketData && !data.config.writer && (
        <p className="section-rule pt-3 pb-4 text-[0.9375rem] text-pretty">{t('gazette.setup.noWriter')}</p>
      )}

      {data.tickers.length === 0 && (
        <section className="section-rule pt-3 pb-6" aria-labelledby="gz-tickers">
          <h2 id="gz-tickers" className="text-headline">{t('gazette.noTickers.title')}</h2>
          <p className="mt-1 text-[0.9375rem] text-pretty">
            {t('gazette.noTickers.body')}{' '}
            <Link to="/net-worth" className="font-medium text-primary">
              {t('gazette.noTickers.link')}
            </Link>
          </p>
        </section>
      )}

      {lead ? (
        <section className="section-rule pt-4 pb-6" aria-labelledby={`gz-a-${lead.id}`}>
          <Meta article={lead} />
          <h2 id={`gz-a-${lead.id}`} className="mt-2 font-display text-[1.875rem] leading-[1.1] font-semibold tracking-[-0.015em] text-balance sm:text-[2.375rem]">
            {lead.headline}
          </h2>
          <p className="mt-3 text-[1.0625rem] leading-relaxed text-muted-foreground text-pretty">{lead.dek}</p>
          <div className="mt-4">
            <ArticleBody article={lead} />
          </div>
          {!lead.explained && <p className="mt-3 text-footnote text-muted-foreground">{t('gazette.unexplained')}</p>}
          <Sources article={lead} />
        </section>
      ) : (
        ready && (
          <section className="section-rule pt-4 pb-6">
            <h2 className="font-display text-[1.5rem] leading-tight font-semibold text-balance">{t('gazette.empty.title')}</h2>
            <p className="mt-2 text-[0.9375rem] text-muted-foreground text-pretty">{t('gazette.empty.body', { pct: data.config.movePct })}</p>
          </section>
        )
      )}

      {rest.length > 0 && (
        <section className="section-rule pt-3 pb-6" aria-labelledby="gz-earlier">
          <h2 id="gz-earlier" className="text-headline">{t('gazette.earlier')}</h2>
          <ol className="mt-2">
            {rest.map((a) => (
              <li key={a.id} className="border-t border-border first:border-t-0">
                <details className="group py-3">
                  <summary className="cursor-pointer list-none rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                    <Meta article={a} />
                    <span className="mt-1 block font-display text-[1.25rem] leading-snug font-semibold text-balance">{a.headline}</span>
                    <span className="mt-1 block text-[0.9375rem] text-muted-foreground text-pretty">{a.dek}</span>
                    <span className="mt-1 block text-footnote font-medium text-primary group-open:hidden">{t('gazette.read')}</span>
                  </summary>
                  <div className="mt-3">
                    <ArticleBody article={a} />
                    {!a.explained && <p className="mt-3 text-footnote text-muted-foreground">{t('gazette.unexplained')}</p>}
                    <Sources article={a} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </section>
      )}

      {data.quotes.length > 0 && (
        <section className="section-rule pt-3 pb-6" aria-labelledby="gz-quotes">
          <h2 id="gz-quotes" className="text-headline">{t('gazette.quotes.title')}</h2>
          <table className="mt-2 w-full table-fixed text-[0.9375rem]">
            <thead>
              <tr className="text-left text-footnote text-muted-foreground">
                <th scope="col" className="py-1.5 font-medium">{t('gazette.quotes.ticker')}</th>
                <th scope="col" className="w-[6.5rem] py-1.5 text-right font-medium">{t('gazette.quotes.close')}</th>
                <th scope="col" className="w-[5.5rem] py-1.5 text-right font-medium">{t('gazette.quotes.day')}</th>
              </tr>
            </thead>
            <tbody>
              {data.quotes.map((q) => {
                const held = data.tickers.find((tk) => tk.symbol === q.symbol)
                return (
                  <tr key={q.symbol} className="border-t border-border">
                    <td className="py-2 pr-2">
                      <span className="block truncate font-semibold">{q.symbol}</span>
                      <span className="block truncate text-footnote text-muted-foreground">
                        {held?.name ?? q.name} · {formatDate(q.date)}
                      </span>
                    </td>
                    <td className="truncate py-2 text-right tabular-nums">{price(q.close, q.currency)}</td>
                    <td className={cn('py-2 pl-2 text-right font-semibold whitespace-nowrap tabular-nums', moveTone(q.changePct))}>{pct(q.changePct)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}

      {data.articles.length > 0 && <p className="pt-2 pb-6 text-footnote text-muted-foreground text-pretty">{t('gazette.disclosure')}</p>}
    </article>
  )
}
