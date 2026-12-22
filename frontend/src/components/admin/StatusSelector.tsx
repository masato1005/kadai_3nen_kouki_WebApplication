import { MultiSelect } from '../ui/MultiSelect'
import type { MultiSelectOption } from '../ui/MultiSelect'
import { RadioGroup } from '../ui/RadioGroup'
import { Loading } from '../ui/Loading'
import './AdminControls.css'

interface StatusSelectorBase {
  options: readonly MultiSelectOption[]
  id?: string
  name?: string
  label?: string
  disabled?: boolean
  loading?: boolean
  error?: string
  required?: boolean
  theme?: 'student' | 'admin'
}
export type StatusSelectorProps = StatusSelectorBase & (
  { mode: 'search'; value: readonly string[]; onChange: (values: string[]) => void }
  | { mode: 'edit'; value: string; onChange: (value: string) => void }
)
/** The caller supplies permitted status choices. No transition or API rules live here. */
export function StatusSelector(props: StatusSelectorProps) {
  const { options, id, name, label = 'ステータス', disabled, loading, error, required, theme } = props
  return <div className={`lf-status-selector lf-status-selector--${props.mode} ${theme ? 'ui-theme' : ''}`} data-ui-theme={theme} aria-busy={loading || undefined}>
    {props.mode === 'search' ? <MultiSelect id={id} name={name} label={label} options={options} value={props.value}
      onChange={props.onChange} disabled={disabled} loading={loading} error={error} required={required} placeholder="未選択" />
      : <RadioGroup id={id} name={name} legend={label} options={options} value={props.value} disabled={disabled || loading}
        error={error} required={required} onChange={event => props.onChange(event.currentTarget.value)} />}
    {loading && <Loading message="ステータスを処理中です" />}
  </div>
}
