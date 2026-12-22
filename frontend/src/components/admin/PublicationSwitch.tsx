import { useId } from 'react'
import { Switch } from '../ui/Switch'
import type { SwitchProps } from '../ui/Switch'
import { Loading } from '../ui/Loading'
import { ErrorMessage } from '../ui/ErrorMessage'
import './AdminControls.css'

export interface PublicationSwitchProps extends SwitchProps {
  loading?: boolean
  error?: string
  theme?: 'student' | 'admin'
}
export function PublicationSwitch({ loading = false, disabled, label = '公開設定', error, theme, ...props }: PublicationSwitchProps) {
  const errorId = useId()
  const description = [props['aria-describedby'], error ? errorId : undefined].filter(Boolean).join(' ') || undefined
  return <div className={`lf-publication ${theme ? 'ui-theme' : ''}`} data-ui-theme={theme} aria-busy={loading || undefined}>
    <Switch {...props} label={label} disabled={disabled || loading} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={description} />
    {loading && <Loading message="公開設定を処理中です" />}
    <ErrorMessage id={errorId} message={error} />
  </div>
}
