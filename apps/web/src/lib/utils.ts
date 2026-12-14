import { type ClassValue, clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * Our iOS-style text styles (app.css @utility) are font sizes, not colors;
 * register them so merging `text-caption text-income` keeps both.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        { text: ['large-title', 'title-2', 'title-3', 'headline', 'footnote', 'caption'] },
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function parseToCents(value: string): number {
  return Math.round(parseFloat(value) * 100)
}
