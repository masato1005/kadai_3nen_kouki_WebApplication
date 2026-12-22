import type { ComponentPropsWithoutRef } from 'react'
import './Layout.css'

export interface PageContainerProps extends ComponentPropsWithoutRef<'main'> {
  as?: 'main' | 'section' | 'div'
}
export function PageContainer({ as: Tag = 'main', className = '', ...props }: PageContainerProps) {
  return <Tag {...props} className={`lf-page-container ${className}`.trim()} />
}
