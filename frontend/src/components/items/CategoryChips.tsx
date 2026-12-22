import { useId } from 'react'
import type { MultiSelectOption } from '../ui/MultiSelect'
import './SearchFilter.css'

export interface CategoryChipsProps {
  options: readonly MultiSelectOption[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  label?: string
}
export function CategoryChips({ options, value, onChange, disabled, label = 'カテゴリ絞り込み' }: CategoryChipsProps) {
  const labelId = useId()
  return <div className="lf-category-chips" role="group" aria-labelledby={labelId}>
    <p id={labelId} className="lf-category-chips__label">{label}</p>
    <div className="lf-category-chips__options">
      {[{ value: '', label: '全てのカテゴリ' }, ...options].map(option => <button type="button" key={option.value}
        disabled={disabled} aria-pressed={value === option.value} onClick={() => onChange(value === option.value ? '' : option.value)}>{option.label}</button>)}
    </div>
  </div>
}
