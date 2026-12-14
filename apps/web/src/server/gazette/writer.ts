import Anthropic from '@anthropic-ai/sdk'
import { betaJSONSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/beta/json-schema'
import type { Headline } from './news'
import type { Move } from './moves'

export const GAZETTE_MODEL = 'claude-opus-5-5'

export interface Draft {
  headline: string
  dek: string
  body: string
  explained: boolean
  /** Headlines the article cites, in citation order ([1] = first). */
  sources: Headline[]
}

const ARTICLE_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string', description: 'Newspaper headline, at most 90 characters, no trailing period.' },
    dek: { type: 'string', description: 'One-sentence standfirst under the headline, at most 200 characters.' },
    body: {
      type: 'string',
      description: '2 to 4 short paragraphs separated by a blank line. Cite headlines inline as [n], n being the 1-based number of the headline in the list.',
    },
    explained: { type: 'boolean', description: 'true only if at least one headline plausibly explains the move.' },
    cited: { type: 'array', items: { type: 'integer' }, description: 'The 1-based numbers of the headlines cited in the body.' },
  },
  required: ['headline', 'dek', 'body', 'explained', 'cited'],
  additionalProperties: false,
} as const

const SYSTEM = `You write "The Gazette", a short private newspaper for one reader about the stocks and funds they own. When one of their holdings moves sharply on a trading day, you write a brief, factual article explaining why.

How to work:
- Base every claim about causes on the numbered headlines you are given. Cite them inline as [n]. Do not cite a headline that does not support the sentence.
- If no headline explains the move, say plainly that no clear catalyst was reported, set "explained" to false, and do not guess. You may note context the headlines do support (a sector-wide fall, an index move).
- Use the figures you are given exactly: the day's change, the close, the reader's position and its impact. Do not invent other numbers, prices, targets or quotes.
- Tone: a calm financial journalist. No advice, no predictions, no exclamation marks. Address the reader directly when mentioning their position ("your position").
- Keep it short: a headline, a one-sentence standfirst, and two to four short paragraphs.`

const fmtMoney = (cents: number, locale: 'en' | 'fr') =>
  new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-US', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100)

export function buildPrompt(move: Move, headlines: Headline[], locale: 'en' | 'fr'): string {
  const sign = move.changePct > 0 ? '+' : ''
  const list = headlines.length
    ? headlines
        .map((h, i) => `[${i + 1}] ${h.title}${h.publisher ? ` (${h.publisher}` : ' ('}${h.publishedAt ? `, ${h.publishedAt.slice(0, 10)}` : ''})`)
        .join('\n')
    : '(no headlines found in the last three days)'
  return [
    `Write the article in ${locale === 'fr' ? 'French' : 'English'}.`,
    '',
    `Holding: ${move.label} (${move.symbol})`,
    `Trading day: ${move.date}`,
    `Day change: ${sign}${move.changePct.toFixed(2)} %`,
    `Close: ${move.close} ${move.currency ?? ''} (previous close ${move.previousClose})`.trim(),
    move.positionValue > 0
      ? `Reader's position: ${fmtMoney(move.positionValue, locale)}, day impact about ${fmtMoney(move.impact, locale)}`
      : "Reader's position value: unknown",
    '',
    'Headlines from the last three days:',
    list,
  ].join('\n')
}

/** Keep only in-range, de-duplicated citations, and renumber the body to match. */
export function resolveCitations(body: string, cited: number[], headlines: Headline[]): { body: string; sources: Headline[] } {
  const order: number[] = []
  for (const n of cited) if (Number.isInteger(n) && n >= 1 && n <= headlines.length && !order.includes(n)) order.push(n)
  // Citations that appear in the body but weren't declared still count.
  for (const m of body.matchAll(/\[(\d+)\]/g)) {
    const n = Number(m[1])
    if (n >= 1 && n <= headlines.length && !order.includes(n)) order.push(n)
  }
  const renumber = new Map(order.map((n, i) => [n, i + 1]))
  const cleaned = body
    .replace(/\[(\d+)\]/g, (_, d: string) => {
      const to = renumber.get(Number(d))
      return to ? `[${to}]` : ''
    })
    .replace(/ +([.,;:])/g, '$1')
  return { body: cleaned.trim(), sources: order.map((n) => headlines[n - 1]) }
}

export class WriterError extends Error {}

export async function writeArticle(
  client: Anthropic,
  move: Move,
  headlines: Headline[],
  locale: 'en' | 'fr',
): Promise<Draft> {
  const response = await client.beta.messages.parse({
    model: GAZETTE_MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    // On a policy decline the API re-runs the request on a fallback model.
    fallbacks: 'default',
    output_config: { effort: 'medium', format: betaJSONSchemaOutputFormat(ARTICLE_SCHEMA) },
    system: SYSTEM,
    messages: [{ role: 'user', content: buildPrompt(move, headlines, locale) }],
  })
  if (response.stop_reason === 'refusal') throw new WriterError('The model declined to write this article')
  if (response.stop_reason === 'max_tokens') throw new WriterError('The article was cut off')
  const out = response.parsed_output
  if (!out) throw new WriterError('The article could not be parsed')
  const { body, sources } = resolveCitations(out.body, out.cited, headlines)
  return {
    headline: out.headline.trim(),
    dek: out.dek.trim(),
    body,
    explained: out.explained && sources.length > 0,
    sources,
  }
}
