import { forwardRef } from 'react'
import type { ComponentPropsWithoutRef } from 'react'
import './FormControls.css'

export type TextareaProps = ComponentPropsWithoutRef<'textarea'>

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { rows = 1, className = '', ...props }, ref,
) {
  return <textarea {...props} ref={ref} rows={rows} className={`lf-form-control lf-textarea ${className}`.trim()} />
})
