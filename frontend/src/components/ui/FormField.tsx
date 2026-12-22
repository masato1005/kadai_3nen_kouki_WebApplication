import { useId } from 'react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { ErrorMessage } from './ErrorMessage'
import { RequiredBadge } from './RequiredBadge'
import './FormControls.css'

export interface FormFieldControlProps {
  id: string
  required: boolean
  'aria-invalid'?: true
  'aria-describedby'?: string
}
export interface FormFieldProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'id'> {
  id?: string
  label: ReactNode
  required?: boolean
  hint?: ReactNode
  error?: string
  describedBy?: string
  appearance?: 'standard' | 'login'
  children: (props: FormFieldControlProps) => ReactNode
}

export function FormField({ id, label, required = false, hint, error, describedBy, appearance = 'standard', children, className = '', ...props }: FormFieldProps) {
  const generatedId = useId()
  const controlId = id || `field-${generatedId}`
  const hasHint = hint !== undefined && hint !== null && hint !== false && hint !== ''
  const hasError = Boolean(error?.trim())
  const ids = [describedBy, hasHint ? `${controlId}-hint` : '', hasError ? `${controlId}-error` : '']
    .filter(Boolean).join(' ').split(/\s+/).filter(Boolean)
  const controlProps: FormFieldControlProps = {
    id: controlId,
    required,
    'aria-invalid': hasError ? true : undefined,
    'aria-describedby': [...new Set(ids)].join(' ') || undefined,
  }
  return <div {...props} className={`lf-form-field lf-form-field--${appearance} ${className}`.trim()}>
    <div className="lf-form-field__label-row">
      <label htmlFor={controlId} className="lf-form-field__label">{label}</label>
      {required && <RequiredBadge aria-hidden="true" />}
    </div>
    {children(controlProps)}
    {hasHint && <p id={`${controlId}-hint`} className="lf-form-field__hint">{hint}</p>}
    <ErrorMessage id={`${controlId}-error`} message={error} />
  </div>
}
