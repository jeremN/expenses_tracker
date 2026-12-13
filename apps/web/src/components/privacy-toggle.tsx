import { Eye, EyeOff } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { usePrivacy } from '~/lib/privacy'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

/** Eye button: hides/shows every amount in the app. */
export function PrivacyToggle({ className }: { className?: string }) {
  const { hidden, toggle } = usePrivacy()
  const { t } = useTranslation()
  const label = hidden ? t('privacy.show') : t('privacy.hide')
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={label}
      title={label}
      className={cn('text-foreground', className)}
    >
      {hidden ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
    </Button>
  )
}
