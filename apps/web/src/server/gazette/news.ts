// Headlines from publishers, via Google News RSS search (no key). Each item
// carries the publisher in <source>, so the Gazette can cite who said what.
export interface Headline {
  title: string
  url: string
  publisher: string | null
  publishedAt: string | null // ISO
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m)
    .trim()
}

const tag = (item: string, name: string): string | null => {
  const m = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))
  return m ? decodeEntities(m[1]) : null
}

export function parseRss(xml: string, limit = 12): Headline[] {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? []
  const out: Headline[] = []
  for (const item of items) {
    const rawTitle = tag(item, 'title')
    const url = tag(item, 'link')
    if (!rawTitle || !url || !/^https?:\/\//.test(url)) continue
    const publisher = tag(item, 'source')
    // Google News appends " - Publisher" to every title.
    const title = publisher && rawTitle.endsWith(` - ${publisher}`) ? rawTitle.slice(0, -publisher.length - 3) : rawTitle
    const pub = tag(item, 'pubDate')
    const date = pub ? new Date(pub) : null
    out.push({ title, url, publisher, publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null })
    if (out.length >= limit) break
  }
  return out
}

const LOCALES = {
  fr: 'hl=fr&gl=FR&ceid=FR:fr',
  en: 'hl=en-US&gl=US&ceid=US:en',
} as const

export function newsSearchUrl(query: string, locale: 'en' | 'fr', days = 3): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:${days}d`)}&${LOCALES[locale]}`
}

/** Strip exchange suffixes so "AIR.PA" / "VWCE:XETR" search as "AIR" / "VWCE". */
export const baseTicker = (symbol: string) => symbol.split(/[.:]/)[0]

export async function fetchHeadlines(
  name: string,
  symbol: string,
  locale: 'en' | 'fr',
  fetchImpl: typeof fetch = fetch,
): Promise<Headline[]> {
  const query = `"${name}" OR ${baseTicker(symbol)}`
  const res = await fetchImpl(newsSearchUrl(query, locale), { headers: { Accept: 'application/rss+xml' } })
  if (!res.ok) return []
  return parseRss(await res.text())
}
