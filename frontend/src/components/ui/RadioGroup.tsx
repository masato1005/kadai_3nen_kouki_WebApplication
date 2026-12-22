import { forwardRef, useId } from 'react'
import type { ChangeEventHandler, ComponentPropsWithoutRef, ReactNode } from 'react'
import { ErrorMessage } from './ErrorMessage'
import { RequiredBadge } from './RequiredBadge'
import './SelectionControls.css'

export interface RadioOption {
  value: string
  label: ReactNode
  disabled?: boolean
  id?: string
}
export interface RadioGroupProps extends Omit<ComponentPropsWithoutRef<'fieldset'>, 'children' | 'onChange'> {
  legend: ReactNode
  options: readonly RadioOption[]
  value?: string
  defaultValue?: string
  onChange?: ChangeEventHandler<HTMLInputElement>
  required?: boolean
  hint?: ReactNode
  error?: string
}

export const RadioGroup = forwardRef<HTMLFieldSetElement, RadioGroupProps>(function RadioGroup(
  { id, name, legend, options, value, defaultValue, onChange, required, disabled, hint, error,
    className = '', 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid, form, ...props }, ref,
) {
  const generatedId = useId()
  const groupId = id ?? `radio-${generatedId}`
  const groupName = name ?? `radio-name-${generatedId}`
  const hasHint = hint !== undefined && hint !== null && hint !== false && hint !== ''
  const hasError = Boolean(error?.trim())
  const descriptionIds = [describedBy, hasHint ? `${groupId}-hint` : '', hasError ? `${groupId}-error` : '']
    .filter(Boolean).join(' ').split(/\s+/).filter(Boolean)
  const description = [...new Set(descriptionIds)].join(' ') || undefined
  const invalid = hasError ? true : ariaInvalid
  return <fieldset {...props} ref={ref} id={groupId} name={groupName} disabled={disabled} form={form}
    aria-describedby={description} aria-invalid={invalid} className={`lf-radio-group ${className}`.trim()}>
    <legend className="lf-radio-group__legend">
      <span>{legend}</span>{required && <RequiredBadge aria-hidden="true" />}
    </legend>
    <div className="lf-radio-group__options">
      {options.map((option, index) => {
        const optionId = option.id ?? `${groupId}-option-${index}`
        return <div className="lf-choice lf-choice--radio" key={option.value}>
          <input id={optionId} className="lf-radio" type="radio" name={groupName} value={option.value}
            form={form} required={required} disabled={option.disabled} onChange={onChange}
            checked={value === undefined ? undefined : value === option.value}
            defaultChecked={value === undefined ? defaultValue === option.value : undefined}
            aria-describedby={description} aria-invalid={invalid} />
          <label className="lf-choice__label" htmlFor={optionId}><span className="lf-choice__text">{option.label}</span></label>
        </div>
      })}
    </div>
    {hasHint && <p className="lf-form-field__hint" id={`${groupId}-hint`}>{hint}</p>}
    <ErrorMessage id={`${groupId}-error`} message={error} />
  </fieldset>
})
