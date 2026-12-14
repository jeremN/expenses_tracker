import { useLocale, type Locale, type Currency } from '~/i18n'
import { maskAmount, usePrivacy } from './privacy'

/** BCP 47 tag per app locale, for Intl and toLocale*String. */
export const LOCALE_TAGS: Record<Locale, string> = { en: 'en-US', fr: 'fr-FR' }
const TAGS = LOCALE_TAGS

/**
 * Format integer cents as a currency string for the given locale and currency.
 *
 * The currency is supplied by the caller; when used via `useFormat()`, it is
 * sourced from the active locale context (`LocaleProvider` defaults to EUR).
 */
export function formatMoney(
  cents: number,
  locale: Locale,
  currency: Currency,
): string {
  return new Intl.NumberFormat(TAGS[locale], {
    style: 'currency',
    currency,
  }).format(cents / 100)
}

/** Compact currency for axes and tight labels: €1.2K, €12K, €1.3M. */
export function formatMoneyCompact(
  cents: number,
  locale: Locale,
  currency: Currency,
): string {
  const value = cents / 100
  return new Intl.NumberFormat(TAGS[locale], {
    style: 'currency',
    currency,
    notation: Math.abs(value) >= 10_000 ? 'compact' : 'standard',
    maximumFractionDigits: Math.abs(value) >= 10_000 ? 1 : 0,
  }).format(value)
}

/**
 * Format a stored 'YYYY-MM-DD' string as a locale medium date ("Dec 1, 2026", "1 déc. 2026").
 *
 * Parsed as a LOCAL calendar date — not `new Date(iso)`, which treats the
 * string as UTC midnight and shifts the day in negative-offset timezones.
 */
export function formatDate(iso: string, locale: Locale): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat(TAGS[locale], { dateStyle: 'medium' }).format(new Date(y, m - 1, d))
}

/**
 * The standalone currency symbol for a locale/currency (e.g. EUR -> "€",
 * USD -> "$"), extracted from Intl parts so it tracks the currency selector.
 */
export function currencySymbol(locale: Locale, currency: Currency): string {
  const parts = new Intl.NumberFormat(TAGS[locale], {
    style: 'currency',
    currency,
  }).formatToParts(0)
  return parts.find((p) => p.type === 'currency')?.value ?? currency
}

/** Hook binding the formatters to the active locale and currency from context. */
export function useFormat() {
  const { locale, currency } = useLocale()
  const { hidden } = usePrivacy()
  const mask = (s: string) => (hidden ? maskAmount(s) : s)
  return {
    formatMoney: (cents: number) => mask(formatMoney(cents, locale, currency)),
    formatMoneyCompact: (cents: number) => mask(formatMoneyCompact(cents, locale, currency)),
    formatDate: (iso: string) => formatDate(iso, locale),
    currencySymbol: currencySymbol(locale, currency),
  }
}
