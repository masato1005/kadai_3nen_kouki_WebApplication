import { SingleCascadingSelect } from './SingleCascadingSelect'
import { changeCascadeParent } from './cascadeState'
import { forwardRef, useId, useImperativeHandle, useRef, useState } from 'react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Select } from './Select'
import { FormField } from './FormField'
import { MultiSelect } from './MultiSelect'
import type { MultiSelectOption } from './MultiSelect'
import { SelectionValidation } from './SelectionValidation'
import { sameSelection, uniqueValues } from './selectionState'

export interface CascadingSelection {
  parentValue: string
  childValues: readonly string[]
}
export interface CascadingOption extends MultiSelectOption {
  parentValue: string
}
export interface CascadingSelectProps extends Omit<ComponentPropsWithoutRef<'fieldset'>, 'children' | 'onChange' | 'value' | 'defaultValue'> {
  /** Flyout is single-child; the default native/multi-child UI remains compatible. */
  presentation?: 'native' | 'flyout'
  options: readonly MultiSelectOption[]
  childOptions: readonly CascadingOption[]
  value?: CascadingSelection
  defaultValue?: CascadingSelection
  onChange?: (value: CascadingSelection) => void
  /** Used by native presentation. Flyout always selects zero or one child. */
  maxChildSelections?: number
  allowParentClear?: boolean
  required?: boolean
  childRequired?: boolean
  legend?: ReactNode
  parentPlaceholder?: string
  childPlaceholder?: string
  parentLabel?: ReactNode
  parentLabelText?: string
  childLabel?: string
  parentName?: string
  childName?: string
  loading?: boolean
  loadError?: string
  parentError?: string
  childError?: string
}

export const CascadingSelect = forwardRef<HTMLFieldSetElement, CascadingSelectProps>(function CascadingSelect(props, ref) {
  return props.presentation === 'flyout' ? <SingleCascadingSelect {...props} ref={ref} /> : <NativeCascadingSelect {...props} ref={ref} />
})

const NativeCascadingSelect = forwardRef<HTMLFieldSetElement, CascadingSelectProps>(function NativeCascadingSelect(
  { id, options, childOptions, value, defaultValue = { parentValue: '', childValues: [] }, onChange,
    maxChildSelections, allowParentClear: _allowParentClear, required = true, childRequired = false, legend = '分類',
    parentLabel = 'カテゴリ', parentLabelText: _parentLabelText, childLabel = 'サブカテゴリ', parentPlaceholder, childPlaceholder, parentName, childName,
    loading = false, loadError, parentError, childError, disabled, form, className = '', presentation: _presentation, ...props }, ref,
) {
  const generatedId = useId()
  const groupId = id ?? `cascade-${generatedId}`
  const [initial] = useState(() => ({ parentValue: defaultValue.parentValue, childValues: uniqueValues(defaultValue.childValues) }))
  const [internal, setInternal] = useState(initial)
  const [attempted, setAttempted] = useState(false)
  const groupRef = useRef<HTMLFieldSetElement>(null)
  const parentRef = useRef<HTMLSelectElement>(null)
  useImperativeHandle(ref, () => groupRef.current!, [])
  const controlled = value !== undefined
  const selected = value ?? internal
  const children = uniqueValues(selected.childValues)
  const parentMap = new Map<string, MultiSelectOption>()
  for (const option of options) if (!parentMap.has(option.value)) parentMap.set(option.value, option)
  const parentValid = Boolean(selected.parentValue) && parentMap.has(selected.parentValue)
  const candidates = childOptions.filter(option => option.parentValue === selected.parentValue)
  const parentIssue = !loading && !loadError && selected.parentValue && !parentValid
    ? '現在の候補にないカテゴリです。選び直してください。' : ''
  const issue = loading ? '選択肢の読み込みが完了してから確認してください。'
    : loadError ? '選択肢を取得できません。再取得して確認してください。' : parentIssue
  const childDisabled = disabled || !parentValid || (!candidates.length && !children.length && !childRequired)

  function commit(next: CascadingSelection) {
    if (disabled || loading || loadError) return
    if (next.parentValue === selected.parentValue && sameSelection(children, next.childValues)) return
    const clean = { parentValue: next.parentValue, childValues: uniqueValues(next.childValues) }
    if (!controlled) setInternal(clean)
    onChange?.(clean)
  }

  return <fieldset {...props} ref={groupRef} id={groupId} form={form} disabled={disabled} tabIndex={-1}
    className={`lf-cascade ${className}`.trim()}>
    <legend className="lf-cascade__legend">{legend}</legend>
    <FormField id={`${groupId}-parent`} label={parentLabel} required={required}
      error={parentError || parentIssue || (attempted && required && !selected.parentValue ? 'カテゴリを選択してください。' : undefined)}>
      {field => <Select {...field} ref={parentRef} options={[...parentMap.values()]}
        placeholder={loading ? '読み込み中' : parentPlaceholder ?? '選択してください'}
        value={parentValid ? selected.parentValue : ''} name={parentName} form={form}
        disabled={disabled || loading || Boolean(loadError)} onInvalid={() => setAttempted(true)}
        onChange={event => {
          const parentValue = event.currentTarget.value
          commit(changeCascadeParent(parentValue, children, childOptions))
        }} />}
    </FormField>
    <MultiSelect id={`${groupId}-child`} label={childLabel} options={parentValid ? candidates : []}
      value={children} onChange={childValues => commit({ parentValue: selected.parentValue, childValues })}
      maxSelections={maxChildSelections} required={childRequired} disabled={childDisabled}
      name={childName} form={form} loading={loading} loadError={loadError} error={childError}
      placeholder={childPlaceholder ?? (!selected.parentValue ? '先にカテゴリを選択してください' : !candidates.length && !loading && !loadError ? '候補がありません' : '選択してください')}
      hint={!selected.parentValue ? 'カテゴリを選ぶと候補を表示します。'
        : !candidates.length && !loading && !loadError ? 'このカテゴリにはサブカテゴリがありません。' : undefined} />
    {loading && <p className="lf-multi__note" role="status">選択肢を読み込み中です。</p>}
    <SelectionValidation hasSelection={parentValid} disabled={disabled} message={issue} form={form}
      onReset={() => { if (!controlled) setInternal({ ...initial, childValues: [...initial.childValues] }); setAttempted(false) }}
      onInvalid={shouldFocus => {
        setAttempted(true)
        if (shouldFocus) {
          if (parentRef.current && !parentRef.current.disabled) parentRef.current.focus()
          else groupRef.current?.focus()
        }
      }} />
  </fieldset>
})
