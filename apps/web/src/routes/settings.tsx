import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Button } from '~/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select'
import { Download, Loader2 } from 'lucide-react'
import { ThemeSwitch } from '~/components/theme-switch'
import { useTranslation, useLocale, type Locale, type Currency, CURRENCIES } from '~/i18n'
import { PageHeader } from '~/components/layout/page-header'

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
})

function SettingsPage() {
  const { t } = useTranslation()
  const { locale, setLocale, currency, setCurrency } = useLocale()
  const [isPreparing, setIsPreparing] = useState(false)

  function handleExport() {
    setIsPreparing(true)
    window.location.href = '/api/export'
    setTimeout(() => setIsPreparing(false), 1000)
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <Card>
        <CardHeader>
          <CardTitle className="text-headline">{t('settings.appearance.title')}</CardTitle>
          <CardDescription>{t('settings.appearance.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeSwitch />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-headline">{t('settings.language.title')}</CardTitle>
          <CardDescription>{t('settings.language.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Select
            value={locale}
            onValueChange={(v) => setLocale(v as Locale)}
          >
            <SelectTrigger className="w-48" aria-label={t('settings.language.title')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="fr">Français</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-headline">{t('settings.currency.title')}</CardTitle>
          <CardDescription>{t('settings.currency.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Select
            value={currency}
            onValueChange={(v) => setCurrency(v as Currency)}
          >
            <SelectTrigger className="w-48" aria-label={t('settings.currency.title')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-headline">{t('settings.export.title')}</CardTitle>
          <CardDescription>{t('settings.export.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={handleExport} disabled={isPreparing}>
            {isPreparing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('settings.export.preparing')}
              </>
            ) : (
              <>
                <Download className="mr-2 h-4 w-4" />
                {t('settings.export.button')}
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
