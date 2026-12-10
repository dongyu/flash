import { Controller, useFormContext } from 'react-hook-form'
import type { FieldValues, Path } from 'react-hook-form'
import { cn } from 'cn'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { useDataTableFilterFormContext } from './data-table-filter-form'

export interface DataTableSelectFilterItem {
  value: string
  label: string
}

export interface DataTableSelectFilterProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  name: Path<TFieldValues>
  items: ReadonlyArray<DataTableSelectFilterItem>
  ariaLabel?: string
  placeholder?: string
  defaultValue?: string
  submitOnChange?: boolean
  onValueChange?: (value: string) => void
  disabled?: boolean
  className?: string
  triggerClassName?: string
}

export function DataTableSelectFilter<
  TFieldValues extends FieldValues = FieldValues,
>({
  name,
  items,
  ariaLabel,
  placeholder,
  defaultValue,
  submitOnChange = true,
  onValueChange,
  disabled: disabledProp = false,
  className,
  triggerClassName,
}: DataTableSelectFilterProps<TFieldValues>) {
  const { control } = useFormContext<TFieldValues>()
  const {
    disabled: formDisabled,
    errorId,
    submitForm,
  } = useDataTableFilterFormContext()

  const isDisabled = disabledProp || formDisabled
  const fallbackValue = defaultValue ?? items.at(0)?.value ?? ''

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Select<string>
          value={field.value}
          onValueChange={(nextValue) => {
            const resolvedValue = nextValue ?? fallbackValue
            field.onChange(resolvedValue)
            onValueChange?.(resolvedValue)
            if (submitOnChange) {
              submitForm()
            }
          }}
          items={items}
          disabled={isDisabled}
        >
          <SelectTrigger
            aria-label={ariaLabel}
            aria-invalid={!!fieldState.error}
            aria-describedby={fieldState.error ? errorId : undefined}
            className={cn('w-40', className, triggerClassName)}
          >
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  )
}
