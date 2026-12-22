import { forwardRef } from 'react'
import type { ComponentPropsWithoutRef } from 'react'
import './FormControls.css'

export interface SelectOption {
  value: string | number
  label: string
  disabled?: boolean
}
export interface SelectProps extends Omit<ComponentPropsWithoutRef<'select'>, 'children'> {
  options: readonly SelectOption[]
  placeholder?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { options, placeholder, value, defaultValue, multiple, className = '', ...props }, ref,
) {
  const hasPlaceholder = Boolean(placeholder) && !multiple
  return <select {...props} ref={ref} multiple={multiple} value={value}
    defaultValue={value === undefined ? (defaultValue ?? (hasPlaceholder ? '' : undefined)) : undefined}
    className={`lf-form-control lf-select ${className}`.trim()}>
    {hasPlaceholder && <option value="" disabled>{placeholder}</option>}
    {options.map(option => <option key={`${typeof option.value}-${option.value}`} value={option.value} disabled={option.disabled}>{option.label}</option>)}
  </select>
})
