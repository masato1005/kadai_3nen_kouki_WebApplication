import type { ComponentPropsWithoutRef } from 'react'
import './FormControls.css'

export type RequiredBadgeProps = Omit<ComponentPropsWithoutRef<'span'>, 'children'>

export function RequiredBadge({ className = '', ...props }: RequiredBadgeProps) {
  return <span {...props} className={`lf-required-badge ${className}`.trim()}>必須</span>
}
