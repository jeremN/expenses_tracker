import { Eye, EyeOff } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { usePrivacy } from '~/lib/privacy'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

// Contextual icon swap: opacity + scale + blur, as CSS transitions so a rapid
// double tap reverses mid-flight instead of restarting a keyframe.
// `!size-[18px]` beats the Button's `[&_svg]:size-4`.
const ICON = 'absolute !size-[18px] transition-[opacity,scale,filter] duration-200 ease-out'
const SHOWN = 'opacity-100 scale-100 blur-none'
const HIDDEN = 'opacity-0 scale-50 blur-[2px]'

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
      className={cn('relative text-foreground', className)}
    >
      <Eye className={cn(ICON, hidden ? HIDDEN : SHOWN)} aria-hidden />
      <EyeOff className={cn(ICON, hidden ? SHOWN : HIDDEN)} aria-hidden />
    </Button>
  )
}
