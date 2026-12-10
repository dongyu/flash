import { zodResolver } from '@hookform/resolvers/zod'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
} from 'react'
import type { ReactNode } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import type {
  DefaultValues,
  FieldError as RhfFieldError,
  FieldValues,
  UseFormReturn,
} from 'react-hook-form'
import { cn } from 'cn'
import type { z } from 'zod'

import { Button } from '#/components/ui/button'
import { FieldError } from '#/components/ui/field'
import { useOptionalDataTableContext } from './data-table'

interface DataTableFilterFormContextValue {
  disabled: boolean
  errorId: string
  submitForm: () => void
}

const DataTableFilterFormContext =
  createContext<DataTableFilterFormContextValue | null>(null)

export function useDataTableFilterFormContext(): DataTableFilterFormContextValue {
  const context = useContext(DataTableFilterFormContext)
  if (!context) {
    throw new Error(
      'DataTable filter field components must be used within <DataTableFilterForm>',
    )
  }
  return context
}

export interface DataTableFilterFormProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  schema: z.ZodType<TFieldValues, any, any>
  defaultValues: DefaultValues<TFieldValues>
  values?: TFieldValues
  onSubmit: (values: TFieldValues) => void | Promise<void>
  onReset?: () => void
  hasActiveFilters?: boolean
  resetLabel?: string
  disabled?: boolean
  actions?: ReactNode
  className?: string
  formClassName?: string
  errorClassName?: string
  children: ReactNode | ((form: UseFormReturn<TFieldValues>) => ReactNode)
}

function collectFieldErrors(
  errors: Record<string, unknown>,
): Array<{ message?: string }> {
  const list: Array<{ message?: string }> = []
  for (const value of Object.values(errors)) {
    if (!value || typeof value !== 'object') {
      continue
    }
    const maybeError = value as RhfFieldError
    if (typeof maybeError.message === 'string' && maybeError.message) {
      list.push({ message: maybeError.message })
    }
  }
  return list
}

export function DataTableFilterForm<
  TFieldValues extends FieldValues = FieldValues,
>({
  schema,
  defaultValues,
  values,
  onSubmit,
  onReset,
  hasActiveFilters: hasActiveFiltersProp,
  resetLabel = '重置',
  disabled: disabledProp = false,
  actions,
  className,
  formClassName,
  errorClassName,
  children,
}: DataTableFilterFormProps<TFieldValues>) {
  const tableContext = useOptionalDataTableContext()
  const errorId = useId()

  const form = useForm<TFieldValues>({
    resolver: zodResolver(schema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: (values ?? defaultValues) as DefaultValues<TFieldValues>,
  })

  const serializedValues = values ? JSON.stringify(values) : null
  const prevSerializedValuesRef = useRef<string | null>(serializedValues)

  useEffect(() => {
    if (values && serializedValues !== prevSerializedValuesRef.current) {
      prevSerializedValuesRef.current = serializedValues
      form.reset(values)
    }
  }, [values, serializedValues, form])

  const hasActiveFilters =
    hasActiveFiltersProp ?? tableContext?.hasActiveFilters ?? false
  const resolvedOnReset = onReset ?? tableContext?.onResetFilters
  const isDisabled =
    disabledProp ||
    (tableContext?.isLoading ?? false) ||
    form.formState.isSubmitting

  const handleValidSubmit = useCallback(
    async (submittedValues: TFieldValues) => {
      await onSubmit(submittedValues)
    },
    [onSubmit],
  )

  const submitForm = useCallback(() => {
    void form.handleSubmit(handleValidSubmit)()
  }, [form, handleValidSubmit])

  const handleReset = useCallback(() => {
    form.reset(defaultValues)
    resolvedOnReset?.()
  }, [form, defaultValues, resolvedOnReset])

  const filterFormContext = useMemo<DataTableFilterFormContextValue>(
    () => ({
      disabled: isDisabled,
      errorId,
      submitForm,
    }),
    [isDisabled, errorId, submitForm],
  )

  const errorList = collectFieldErrors(form.formState.errors)

  return (
    <FormProvider {...form}>
      <DataTableFilterFormContext.Provider value={filterFormContext}>
        <div className={cn('flex flex-1 flex-col gap-2', className)}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <form
              noValidate
              onSubmit={form.handleSubmit(handleValidSubmit)}
              className={cn(
                'flex flex-1 flex-wrap items-center gap-2',
                formClassName,
              )}
            >
              {typeof children === 'function' ? children(form) : children}
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isDisabled}
                  onClick={handleReset}
                >
                  {resetLabel}
                </Button>
              ) : null}
            </form>
            {actions ? (
              <div className="flex flex-wrap items-center gap-2">{actions}</div>
            ) : null}
          </div>
          {errorList.length > 0 ? (
            <FieldError
              id={errorId}
              errors={errorList}
              className={errorClassName}
            />
          ) : null}
        </div>
      </DataTableFilterFormContext.Provider>
    </FormProvider>
  )
}
