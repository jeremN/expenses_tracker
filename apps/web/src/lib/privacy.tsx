import { createContext, useContext, useState, type ReactNode } from 'react'

/**
 * Privacy mode ("hide amounts"): masks every money value rendered through
 * `useFormat()` — handy in public. Persisted in a cookie (not localStorage)
 * so the server renders the same masked markup: no flash of real amounts and
 * no hydration mismatch.
 */
export const PRIVACY_COOKIE = 'privacy'

interface PrivacyContextValue {
  hidden: boolean
  toggle: () => void
}

const PrivacyContext = createContext<PrivacyContextValue>({ hidden: false, toggle: () => {} })

export function PrivacyProvider({ initial, children }: { initial: boolean; children: ReactNode }) {
  const [hidden, setHidden] = useState(initial)
  function toggle() {
    setHidden((h) => {
      const next = !h
      document.cookie = `${PRIVACY_COOKIE}=${next ? '1' : '0'}; path=/; max-age=31536000; SameSite=Lax`
      return next
    })
  }
  return <PrivacyContext.Provider value={{ hidden, toggle }}>{children}</PrivacyContext.Provider>
}

export function usePrivacy() {
  return useContext(PrivacyContext)
}

/** Read the privacy flag from a Cookie header (server side). */
export function parsePrivacyCookie(header: string | null | undefined): boolean {
  if (!header) return false
  return header.split(';').some((c) => c.trim() === `${PRIVACY_COOKIE}=1`)
}

/** Replace the digits of a formatted amount, keeping sign and currency: "−€1,234.56" → "−€••••". */
export function maskAmount(formatted: string): string {
  return formatted.replace(/\d(?:[\d.,\s  ]*\d)?/g, '••••')
}
