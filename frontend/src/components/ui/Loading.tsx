import type { ComponentPropsWithoutRef } from 'react'
import '../CustomButton.css'
import './Feedback.css'

export interface LoadingProps extends ComponentPropsWithoutRef<'div'> {
  message?: string
  theme?: 'student' | 'admin'
}
export function Loading({ message = '読み込み中です', theme, className = '', ...props }: LoadingProps) {
  return <div {...props} role="status" aria-live="polite" aria-atomic="true" data-ui-theme={theme}
    className={`lf-loading ${theme ? 'ui-theme' : ''} ${className}`.trim()}>
    <span className="app-button__spinner" aria-hidden="true" /><span>{message}</span>
  </div>
}
