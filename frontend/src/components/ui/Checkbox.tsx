import { forwardRef, useId } from 'react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { RequiredBadge } from './RequiredBadge'
import './SelectionControls.css'

export interface CheckboxProps extends Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'children' | 'role'> {
  label?: ReactNode
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { id, label, required, className = '', ...props }, ref,
) {
  const generatedId = useId()
  const controlId = id ?? `checkbox-${generatedId}`
  return <div className="lf-choice">
    <input {...props} ref={ref} id={controlId} type="checkbox" required={required}
      className={`lf-checkbox ${className}`.trim()} />
    {label != null && <label className="lf-choice__label" htmlFor={controlId}>
      <span className="lf-choice__text">{label}</span>
      {required && <RequiredBadge aria-hidden="true" />}
    </label>}
  </div>
})
