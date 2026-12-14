import { describe, expect, it } from 'vitest'
import { maskAmount, parsePrivacyCookie } from './privacy'

describe('maskAmount', () => {
  it('keeps sign and currency, hides digits', () => {
    expect(maskAmount('−€1,234.56')).toBe('−€••••')
    expect(maskAmount('+$12.00')).toBe('+$••••')
  })
  it('handles French formatting with narrow no-break spaces', () => {
    expect(maskAmount('1 234,56 €')).toBe('•••• €')
  })
  it('masks compact values', () => {
    expect(maskAmount('€21.6K')).toBe('€••••K')
  })
})

describe('parsePrivacyCookie', () => {
  it('reads the flag', () => {
    expect(parsePrivacyCookie('a=b; privacy=1')).toBe(true)
    expect(parsePrivacyCookie('privacy=0')).toBe(false)
    expect(parsePrivacyCookie(null)).toBe(false)
  })
})
