import type { Category } from '@tracker/shared'
import { Pencil, Trash2 } from 'lucide-react'
import { RowActions } from '~/components/ui/row-actions'
import { useTranslation } from '~/i18n'
import { CategoryIcon } from '~/lib/category-icon'

interface CategoryListProps {
  categories: Category[]
  onEdit: (category: Category) => void
  onDelete: (category: Category) => void
}

export function CategoryList({ categories, onEdit, onDelete }: CategoryListProps) {
  const { t } = useTranslation()

  if (categories.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed p-12 text-center">
        <p className="text-lg font-medium text-muted-foreground">{t('categories.empty.title')}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('categories.empty.subtitle')}
        </p>
      </div>
    )
  }

  return (
    <ul className="overflow-hidden rounded-2xl bg-card">
      {categories.map((category, idx) => (
        <li
          key={category.id}
          className={`flex min-h-14 items-center justify-between gap-2 py-2 pr-2 pl-4 ${idx > 0 ? 'border-t border-border' : ''}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            {(() => {
              // Guard the hex-alpha suffix: only a 6-digit hex takes the '20'
              // alpha; anything else falls back so a stray value can't render a
              // wrong color.
              const color = /^#[0-9a-fA-F]{6}$/.test(category.color ?? '')
                ? (category.color as string)
                : '#6b7280'
              return (
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: color + '20', color }}
                >
                  <CategoryIcon name={category.icon} className="h-4 w-4" />
                </span>
              )
            })()}
            <p className="truncate font-medium">{category.name}</p>
          </div>

          <RowActions
            actions={[
              { label: t('categories.editAction', { name: category.name }), icon: Pencil, onSelect: () => onEdit(category) },
              {
                label: t('categories.deleteAction', { name: category.name }),
                icon: Trash2,
                onSelect: () => onDelete(category),
                destructive: true,
              },
            ]}
          />
        </li>
      ))}
    </ul>
  )
}
