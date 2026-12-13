import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import type { ReactNode } from 'react'
import appCss from '~/styles/app.css?url'
import { Sidebar } from '~/components/layout/sidebar'
import { MobileNav } from '~/components/layout/mobile-nav'
import { ThemeProvider } from '~/components/theme-provider'
import { LocaleProvider, parseAcceptLanguage, type Locale } from '~/i18n'
import { Toaster } from 'sonner'
import { useTheme } from '~/components/theme-provider'
import { withServerFn } from '~/server/logger'

const getInitialLocale = createServerFn({ method: 'GET' }).handler(
  withServerFn('server-fn:getInitialLocale', async (): Promise<Locale> => {
    const request = getRequest()
    return parseAcceptLanguage(request?.headers.get('accept-language') ?? null)
  }),
)

export const Route = createRootRoute({
  loader: async (): Promise<{ locale: Locale }> => {
    const locale = await getInitialLocale()
    return { locale }
  },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#f2f2f7', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#000000', media: '(prefers-color-scheme: dark)' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      { title: 'Expenses Tracker' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
    scripts: [
      {
        children: `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme:dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}})()`,
      },
    ],
  }),
  component: RootComponent,
})

function RootComponent() {
  const { locale } = Route.useLoaderData()
  return (
    <RootDocument locale={locale}>
      <Outlet />
    </RootDocument>
  )
}

function RootDocument({
  locale,
  children,
}: Readonly<{ locale: Locale; children: ReactNode }>) {
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <LocaleProvider initial={locale}>
          <ThemeProvider>
            <div className="flex min-h-dvh">
              <Sidebar className="hidden md:flex" />
              <main className="min-w-0 flex-1 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 md:ml-64 md:px-8 md:pt-8 md:pb-10">
                <div className="mx-auto w-full max-w-5xl">{children}</div>
              </main>
              <MobileNav className="md:hidden" />
            </div>
            <ToasterWithTheme />
          </ThemeProvider>
        </LocaleProvider>
        <Scripts />
      </body>
    </html>
  )
}

/** Toasts sit above the tab bar on phones and follow the resolved theme. */
function ToasterWithTheme() {
  const { resolvedTheme } = useTheme()
  return (
    <Toaster
      richColors
      closeButton
      theme={resolvedTheme}
      position="top-center"
      offset={{ top: 'max(12px, env(safe-area-inset-top))' }}
      mobileOffset={{ top: 'max(12px, env(safe-area-inset-top))' }}
    />
  )
}
