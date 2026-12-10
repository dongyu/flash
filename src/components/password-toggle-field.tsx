import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'

import { Field, FieldError, FieldLabel } from '#/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#/components/ui/input-group'

export interface PasswordToggleFieldProps {
  id: string
  label: string
  placeholder: string
  autoComplete: string
  registration: UseFormRegisterReturn
  error?: { message?: string }
  disabled?: boolean
}

export function PasswordToggleField({
  id,
  label,
  placeholder,
  autoComplete,
  registration,
  error,
  disabled,
}: PasswordToggleFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupInput
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          {...registration}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            type="button"
            size="icon-xs"
            disabled={disabled}
            aria-label={visible ? `隐藏${label}` : `显示${label}`}
            aria-pressed={visible}
            aria-controls={id}
            onClick={() => setVisible((prev) => !prev)}
          >
            {visible ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <FieldError id={`${id}-error`} errors={[error]} />
    </Field>
  )
}
