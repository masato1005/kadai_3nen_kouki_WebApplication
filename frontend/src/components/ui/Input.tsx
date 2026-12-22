import { forwardRef } from 'react'
import type { ComponentPropsWithoutRef } from 'react'
import './FormControls.css'

export interface InputProps extends ComponentPropsWithoutRef<'input'> {
  appearance?: 'standard' | 'login' | 'search'
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { appearance = 'standard', type = 'text', className = '', ...props }, ref,
) {
  return <input {...props} ref={ref} type={type}
    className={`lf-form-control lf-input lf-form-control--${appearance} ${className}`.trim()} />
})
