import { forwardRef, useId, useImperativeHandle, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { CascadingSelectProps, CascadingSelection } from './CascadingSelect'
import { changeCascadeParent } from './cascadeState'
import { FormField } from './FormField'
import { SelectionValidation } from './SelectionValidation'
import { Popover } from './Popover'
import arrow from './assets/cascade-arrow.svg'
import './SingleCascadingSelect.css'

/** Opt-in single-child flyout; the existing multi-child cascade stays unchanged. */
export const SingleCascadingSelect = forwardRef<HTMLFieldSetElement, CascadingSelectProps>(function SingleCascadingSelect(
  { id, options, childOptions, value, defaultValue = { parentValue: '', childValues: [] }, onChange,
    required = true, childRequired = false, legend = '分類', parentLabel = 'カテゴリ', childLabel = 'サブカテゴリ',
    parentLabelText = typeof parentLabel === 'string' ? parentLabel : '親項目',
    parentPlaceholder = '選択してください', childPlaceholder = '選択してください', parentName, childName,
    allowParentClear = false, loading, loadError, parentError, childError, disabled, form, className = '',
    presentation: _presentation, maxChildSelections: _max, ...props }, ref,
) {
  const generated = useId(), groupId = id ?? `single-cascade-${generated}`
  const root = useRef<HTMLFieldSetElement>(null), parent = useRef<HTMLButtonElement>(null), child = useRef<HTMLButtonElement>(null)
  const columns = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => root.current!, [])
  const [internal, setInternal] = useState(defaultValue), [open, setOpen] = useState<'parent' | 'child' | null>(null)
  const [childAttempt, setChildAttempt] = useState(false), [attempted, setAttempted] = useState(false)
  const selected = value ?? internal, candidates = childOptions.filter(row => row.parentValue === selected.parentValue)
  const parentOption = options.find(row => row.value === selected.parentValue)
  const childOption = candidates.find(row => row.value === selected.childValues[0])
  const blocked = Boolean(disabled || loading || loadError)
  const parentIssue = parentError || (selected.parentValue && !parentOption ? `現在の候補にない${parentLabelText}です。選び直してください。` : attempted && required && !parentOption ? `${parentLabelText}を選択してください。` : undefined)
  const childIssue = childError || (!parentOption && childAttempt ? `先に${parentLabelText}を選択してください。` : undefined)
    || (selected.childValues.length && (!childOption || selected.childValues.length > 1) ? `現在の候補にない${childLabel}です。選び直してください。` : undefined)
    || (attempted && childRequired && !childOption ? `${childLabel}を選択してください。` : undefined)
  function commit(next: CascadingSelection) {
    if (blocked) return
    if (value === undefined) setInternal(next)
    onChange?.(next)
  }
  function show(which: 'parent' | 'child') {
    if (blocked) return
    if (which === 'child' && !parentOption) { setChildAttempt(true); return }
    setOpen(current => current === which ? null : which)
  }
  function keys(event: KeyboardEvent<HTMLElement>) {
    const target = event.target as HTMLElement
    const column = target.closest('[data-cascade-column]')
    const buttons = Array.from(column?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
    const index = buttons.indexOf(target as HTMLButtonElement)
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && buttons.length) {
      event.preventDefault()
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      buttons[next]?.focus()
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const other = columns.current?.querySelector<HTMLButtonElement>(`[data-cascade-column="${event.key === 'ArrowRight' ? 'child' : 'parent'}"] button`)
      if (other) { event.preventDefault(); other.focus() }
    }
  }
  function openKey(event: KeyboardEvent<HTMLButtonElement>, which: 'parent' | 'child') {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    // Cancel an in-progress smooth focus scroll before measuring a keyboard-opened popup.
    event.currentTarget.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    if (which === 'child' && !parentOption) { setChildAttempt(true); return }
    setOpen(which)
    requestAnimationFrame(() => {
      const buttons = columns.current?.querySelectorAll<HTMLButtonElement>(`[data-cascade-column="${which}"] button`)
      ;(event.key === 'ArrowUp' ? buttons?.[buttons.length - 1] : buttons?.[0])?.focus()
    })
  }
  return <fieldset {...props} ref={root} id={groupId} form={form} disabled={disabled} className={`lf-cascade lf-single-cascade ${className}`}>
    <legend className="lf-cascade__legend">{legend}</legend>
    <FormField id={`${groupId}-parent`} label={parentLabel} required={required} error={parentIssue}>
      {field => <button {...field} ref={parent} type="button" disabled={blocked} className={`lf-form-control lf-single-cascade__trigger${parentOption ? '' : ' is-empty'}`}
        aria-expanded={!blocked && open === 'parent'} aria-controls={`${groupId}-popup`} onClick={() => show('parent')} onKeyDown={e => openKey(e, 'parent')}>
        {parentOption?.label ?? (loading ? '読み込み中' : parentPlaceholder)}</button>}
    </FormField>
    <FormField id={`${groupId}-child`} label={childLabel} required={childRequired} error={childIssue}>
      {field => <button {...field} ref={child} type="button" disabled={blocked} className={`lf-form-control lf-single-cascade__trigger${childOption ? '' : ' is-empty'}`}
        aria-expanded={!blocked && open === 'child'} aria-controls={`${groupId}-popup`} onClick={() => show('child')} onKeyDown={e => openKey(e, 'child')}>
        {childOption?.label ?? childPlaceholder}</button>}
    </FormField>
    <Popover open={Boolean(open) && !blocked} anchorRef={open === 'child' ? child : parent} scopeRef={root} onClose={() => setOpen(null)}
      id={`${groupId}-popup`} label={`${parentLabelText}・${childLabel}の候補`} role="group" portal align="auto" closeWhenAnchorHidden width={open === 'parent' ? 516 : 274} className={`lf-single-cascade__popup${open === 'child' ? ' lf-single-cascade__popup--child' : ''}`}>
      <div ref={columns} className="lf-single-cascade__columns" onKeyDown={keys}>
        {open === 'parent' && <div data-cascade-column="parent" role="group" aria-label={`${parentLabelText}の候補`}>
          {allowParentClear && <button type="button" aria-pressed={!parentOption} onClick={() => {
            commit({ parentValue: '', childValues: [] }); setChildAttempt(false); setOpen(null); parent.current?.focus()
          }}>未選択</button>}
          {options.map(option => <button type="button" key={option.value} aria-pressed={selected.parentValue === option.value} onClick={() => {
            commit(changeCascadeParent(option.value, selected.childValues, childOptions)); setChildAttempt(false)
          }}>{option.label}<img src={arrow} alt="" /></button>)}
        </div>}
        <div data-cascade-column="child" role="group" aria-label={`${childLabel}の候補`}>
          {!parentOption ? <p>{parentLabelText}を選択してください。</p> : <>
            <button type="button" aria-pressed={!childOption} onClick={() => { commit({ parentValue: selected.parentValue, childValues: [] }); setOpen(null); (open === 'child' ? child : parent).current?.focus() }}>未選択</button>
            {candidates.map(option => <button key={option.value} type="button" aria-pressed={childOption?.value === option.value} onClick={() => {
              commit({ parentValue: selected.parentValue, childValues: [option.value] }); setOpen(null); (open === 'child' ? child : parent).current?.focus()
            }}>{option.label}</button>)}
            {!candidates.length && <p>この{parentLabelText}には{childLabel}がありません。</p>}
          </>}
        </div>
      </div>
    </Popover>
    {parentName && <input type="hidden" name={parentName} value={selected.parentValue} disabled={disabled} form={form} />}
    {childName && selected.childValues.map(item => <input key={item} type="hidden" name={childName} value={item} disabled={disabled} form={form} />)}
    <SelectionValidation hasSelection={Boolean(parentOption)} required={required} disabled={disabled} form={form} message={parentIssue || childIssue || (loading ? '読み込み中です。' : loadError) || (childRequired && !childOption ? 'サブカテゴリを選択してください。' : '')}
      onReset={() => { if (value === undefined) setInternal(defaultValue); setOpen(null); setAttempted(false); setChildAttempt(false) }}
      onInvalid={focus => { setAttempted(true); if (focus) parent.current?.focus() }} />
  </fieldset>
})
