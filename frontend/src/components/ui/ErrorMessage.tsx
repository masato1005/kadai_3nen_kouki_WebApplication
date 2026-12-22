import type { ComponentPropsWithoutRef } from 'react'
import './FormControls.css'

export interface ErrorMessageProps extends Omit<ComponentPropsWithoutRef<'p'>, 'children'> {
  message?: string
}

export function ErrorMessage({ message, className = '', role = 'alert', ...props }: ErrorMessageProps) {
  if (!message?.trim()) return null
  return <p {...props} className={`lf-error-message ${className}`.trim()} role={role} aria-atomic={props['aria-atomic'] ?? true}>{message}</p>
}
