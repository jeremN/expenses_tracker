import { useForm } from 'react-hook-form'
import { useSchemaResolver } from '~/i18n/use-schema-resolver'
import { createRecurringRuleSchema } from '@tracker/shared'
import type { CreateRecurringRule, RecurringRule, Category } from '@tracker/shared'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '~/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select'
import { parseToCents } from '~/lib/utils'
import { useTranslation } from '~/i18n'

interface RecurringFormProps {
  defaultValues?: RecurringRule
  categories: Category[]
  onSubmit: (data: CreateRecurringRule) => void
  isSubmitting?: boolean
}

export function RecurringForm({
  defaultValues,
  categories,
  onSubmit,
  isSubmitting,
}: RecurringFormProps) {
  const form = useForm<CreateRecurringRule>({
    resolver: useSchemaResolver(createRecurringRuleSchema),
    defaultValues: {
      type: defaultValues?.type ?? 'expense',
      amount: defaultValues?.amount ?? 0,
      description: defaultValues?.description ?? '',
      categoryId: defaultValues?.categoryId ?? undefined,
      frequency: defaultValues?.frequency ?? 'monthly',
      startDate: defaultValues?.startDate ?? new Date().toISOString().slice(0, 10),
      endDate: defaultValues?.endDate ?? undefined,
    },
  })

  const { t } = useTranslation()
  // Amount as a plain decimal string for the number input (NOT a localized
  // currency string — that belongs to display via useFormat, not inputs).
  const amountInDollars = defaultValues ? (defaultValues.amount / 100).toString() : ''

  function handleFormSubmit(data: CreateRecurringRule) {
    onSubmit(data)
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('transactions.field.type')}</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder={t('recurring.form.selectType')} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="income">{t('common.income')}</SelectItem>
                  <SelectItem value="expense">{t('common.expense')}</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="amount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('transactions.field.amount')}</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  defaultValue={amountInDollars}
                  onChange={(e) => {
                    const cents = parseToCents(e.target.value)
                    field.onChange(cents)
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('transactions.field.description')}</FormLabel>
              <FormControl>
                <Input
                  placeholder={t('recurring.form.descriptionPlaceholder')}
                  {...field}
                  value={field.value ?? ''}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="categoryId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('transactions.field.category')}</FormLabel>
              <Select
                onValueChange={(val) => field.onChange(val === '_none' ? undefined : Number(val))}
                defaultValue={field.value?.toString() ?? '_none'}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder={t('recurring.form.selectCategory')} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="_none">{t('common.noCategory')}</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id.toString()}>
                      <span className="flex items-center gap-2">
                        {cat.color && (
                          <span
                            className="inline-block h-3 w-3 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                        )}
                        {cat.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="frequency"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('recurring.form.frequency')}</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder={t('recurring.form.selectFrequency')} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="weekly">{t('recurring.freq.weekly')}</SelectItem>
                  <SelectItem value="monthly">{t('recurring.freq.monthly')}</SelectItem>
                  <SelectItem value="yearly">{t('recurring.freq.yearly')}</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="startDate"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('recurring.form.startDate')}</FormLabel>
              <FormControl>
                <Input type="date" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="endDate"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('recurring.form.endDate')}</FormLabel>
              <FormControl>
                <Input
                  type="date"
                  value={field.value ?? ''}
                  onChange={(e) => field.onChange(e.target.value || undefined)}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t('common.saving')
              : defaultValues
                ? t('recurring.form.update')
                : t('recurring.form.create')}
          </Button>
        </div>
      </form>
    </Form>
  )
}
