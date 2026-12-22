import { forwardRef, useId } from 'react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { RequiredBadge } from './RequiredBadge'
import './SelectionControls.css'

export interface SwitchProps extends Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'children' | 'role'> {
  label?: ReactNode
}

export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { id, label, required, className = '', ...props }, ref,
) {
  const generatedId = useId()
  const controlId = id ?? `switch-${generatedId}`
  return <div className="lf-choice lf-choice--switch">
    <input {...props} ref={ref} id={controlId} type="checkbox" role="switch" required={required}
      className={`lf-switch ${className}`.trim()} />
    {label != null && <label className="lf-choice__label" htmlFor={controlId}>
      <span className="lf-choice__text">{label}</span>
      {required && <RequiredBadge aria-hidden="true" />}
    </label>}
  </div>
})
