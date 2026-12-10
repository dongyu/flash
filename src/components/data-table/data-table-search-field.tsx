import { useEffect, useRef } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import type { FieldValues, Path } from 'react-hook-form'
import { SearchIcon, XIcon } from 'lucide-react'
import { cn } from 'cn'

import { Button } from '#/components/ui/button'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#/components/ui/input-group'
import { useDataTableFilterFormContext } from './data-table-filter-form'

export interface DataTableSearchFieldProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  name: Path<TFieldValues>
  placeholder?: string
  ariaLabel?: string
  trigger?: 'submit' | 'debounce'
  debounceMs?: number
  submitLabel?: string
  showSubmitButton?: boolean
  disabled?: boolean
  className?: string
  inputClassName?: string
}

export function DataTableSearchField<
  TFieldValues extends FieldValues = FieldValues,
>({
  name,
  placeholder = '搜索...',
  ariaLabel = '搜索',
  trigger = 'submit',
  debounceMs = 300,
  submitLabel = '搜索',
  showSubmitButton,
  disabled: disabledProp = false,
  className,
  inputClassName,
}: DataTableSearchFieldProps<TFieldValues>) {
  const { control } = useFormContext<TFieldValues>()
  const {
    disabled: formDisabled,
    errorId,
    submitForm,
  } = useDataTableFilterFormContext()
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const focusAfterClearRef = useRef(false)

  const isDisabled = disabledProp || formDisabled
  const shouldShowSubmitButton = showSubmitButton ?? trigger === 'submit'

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!focusAfterClearRef.current || isDisabled) {
      return
    }
    focusAfterClearRef.current = false
    inputRef.current?.focus()
  })

  function clearPendingDebounce() {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  return (
    <>
      <Controller
        control={control}
        name={name}
        render={({ field, fieldState }) => (
          <InputGroup className={cn('w-full sm:max-w-xs', className)}>
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              placeholder={placeholder}
              aria-label={ariaLabel}
              aria-invalid={!!fieldState.error}
              aria-describedby={fieldState.error ? errorId : undefined}
              disabled={isDisabled}
              className={cn(
                '[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden',
                inputClassName,
              )}
              name={field.name}
              ref={(element: HTMLInputElement | null) => {
                field.ref(element)
                inputRef.current = element
              }}
              value={field.value ?? ''}
              onBlur={field.onBlur}
              onChange={(event) => {
                field.onChange(event)
                if (trigger === 'debounce') {
                  clearPendingDebounce()
                  timerRef.current = setTimeout(() => {
                    timerRef.current = null
                    submitForm()
                  }, debounceMs)
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && trigger === 'debounce') {
                  clearPendingDebounce()
                }
              }}
            />
            {field.value ? (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  type="button"
                  size="icon-xs"
                  aria-label="清空搜索"
                  disabled={isDisabled}
                  onClick={() => {
                    clearPendingDebounce()
                    focusAfterClearRef.current = true
                    field.onChange('')
                    submitForm()
                  }}
                >
                  <XIcon />
                </InputGroupButton>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
        )}
      />
      {shouldShowSubmitButton ? (
        <Button type="submit" variant="outline" disabled={isDisabled}>
          {submitLabel}
        </Button>
      ) : null}
    </>
  )
}
