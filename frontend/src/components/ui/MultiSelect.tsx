import { forwardRef, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react'
import type { SelectOption } from './Select'
import { Checkbox } from './Checkbox'
import { FormField } from './FormField'
import { SelectionValidation } from './SelectionValidation'
import { changeSelection, sameSelection, selectionLimit, uniqueValues } from './selectionState'
import './MultiSelect.css'
import { PopupPortal } from './PopupPortal'
import { popupPosition } from './popupPosition'
import { exitPopupOnTab } from './popupFocus'

export type MultiSelectOption = Pick<SelectOption, 'label'> & { value: string }
export interface MultiSelectProps extends Omit<ComponentPropsWithoutRef<'button'>,
  'children' | 'type' | 'role' | 'value' | 'defaultValue' | 'onChange' | 'name' | 'aria-expanded' | 'aria-controls' | 'aria-haspopup'> {
  label: string
  options: readonly MultiSelectOption[]
  value?: readonly string[]
  defaultValue?: readonly string[]
  onChange?: (values: string[]) => void
  maxSelections?: number
  name?: string
  required?: boolean
  placeholder?: string
  hint?: ReactNode
  error?: string
  loading?: boolean
  loadError?: string
  emptyMessage?: string
}

export const MultiSelect = forwardRef<HTMLButtonElement, MultiSelectProps>(function MultiSelect(
  { id, label, options, value, defaultValue = [], onChange, maxSelections, name, required = false,
    placeholder = '選択してください', hint, error, loading = false, loadError,
    emptyMessage = '選択肢がありません', disabled, form, className = '',
    'aria-describedby': describedBy, 'aria-invalid': ariaInvalid, onClick, onKeyDown, ...buttonProps }, ref,
) {
  const generatedId = useId()
  const controlId = id ?? `multi-${generatedId}`
  const [initial] = useState(() => uniqueValues(defaultValue))
  const [internal, setInternal] = useState(initial)
  const [open, setOpen] = useState(false)
  const [previousBlocked, setPreviousBlocked] = useState(Boolean(disabled || loading || loadError))
  const [attempted, setAttempted] = useState(false)
  const [position, setPosition] = useState<CSSProperties>()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const focusOnOpen = useRef<'first' | 'last' | null>(null)
  useImperativeHandle(ref, () => triggerRef.current!, [])
  const controlled = value !== undefined
  const selected = uniqueValues(value ?? internal)
  const limit = selectionLimit(maxSelections)
  const optionMap = new Map<string, MultiSelectOption>()
  for (const option of options) if (!optionMap.has(option.value)) optionMap.set(option.value, option)
  const available = [...optionMap.values()]
  const busy = loading || Boolean(loadError)
  const blocked = Boolean(disabled || busy)
  if (previousBlocked !== blocked) {
    setPreviousBlocked(blocked)
    if (blocked) setOpen(false)
  }
  const unknown = busy ? [] : selected.filter(item => !optionMap.has(item))
  const overLimit = limit !== undefined && selected.length > limit
  const issue = loading ? '選択肢の読み込みが完了してから確認してください。'
    : loadError ? '選択肢を取得できません。再取得して確認してください。'
      : unknown.length ? '現在の候補にない選択が含まれています。解除して選び直してください。'
        : overLimit ? `選択数を${limit}個以下にしてください。`
          : required && !selected.length ? '項目を選択してください。' : ''
  const visibleError = error || loadError || (!busy && (unknown.length || overLimit || attempted) ? issue : undefined)
  const panelId = `${controlId}-panel`
  const countId = `${controlId}-count`
  const requiredId = `${controlId}-required`
  const labelForValue = (item: string, index: number) => optionMap.get(item)?.label ?? (busy ? `選択済みの項目${index + 1}` : `候補にない選択${index + 1}`)

  function commit(next: string[]) {
    if (disabled || busy || sameSelection(selected, next)) return
    if (!controlled) setInternal(next)
    onChange?.([...next])
  }
  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (rootRef.current?.contains(document.activeElement) || panelRef.current?.contains(document.activeElement))) {
        event.preventDefault(); setOpen(false); triggerRef.current?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  useLayoutEffect(() => {
    if (!open) return
    const trigger = triggerRef.current
    if (!trigger) return
    const place = () => {
      const rect = trigger.getBoundingClientRect()
      const viewport = window.visualViewport
      const topEdge = viewport?.offsetTop ?? 0
      const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight)
      const { align: _align, ...next } = popupPosition(rect, { left: viewport?.offsetLeft ?? 0, top: topEdge,
        width: viewport?.width ?? document.documentElement.clientWidth, height: bottomEdge - topEdge },
      rect.width, panelRef.current?.getBoundingClientRect().height ?? 360, { limit: 360 })
      setPosition(next)
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(place)
    observer?.observe(trigger)
    return () => {
      window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true)
      window.visualViewport?.removeEventListener('resize', place); window.visualViewport?.removeEventListener('scroll', place)
      observer?.disconnect()
    }
  }, [open])
  useLayoutEffect(() => {
    if (!open || !position || !focusOnOpen.current) return
    const inputs = panelRef.current?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:not(:disabled)')
    const target = focusOnOpen.current === 'last' ? inputs?.[inputs.length - 1] : inputs?.[0]
    ;(target ?? panelRef.current?.querySelector<HTMLButtonElement>('button'))?.focus()
    focusOnOpen.current = null
  }, [open, position])

  return <div ref={rootRef} className={`lf-multi ${className}`.trim()}>
    <FormField id={controlId} label={label} required={required} hint={hint} error={visibleError}
      describedBy={[describedBy, countId, required ? requiredId : ''].filter(Boolean).join(' ')}>
      {field => <>
        <SelectionValidation hasSelection={selected.length > 0} required={required} disabled={disabled}
          message={issue} form={form} onReset={() => {
            if (!controlled) setInternal([...initial])
            setAttempted(false); setOpen(false)
          }} onInvalid={shouldFocus => {
            setAttempted(true)
            if (shouldFocus) triggerRef.current?.focus()
          }} />
        <button {...buttonProps} ref={triggerRef} id={field.id} type="button" form={form} disabled={disabled}
          className={`lf-form-control lf-multi__trigger${selected.length ? '' : ' lf-multi__trigger--empty'}`}
          aria-expanded={open && !disabled} aria-controls={panelId}
          aria-describedby={field['aria-describedby']} aria-invalid={field['aria-invalid'] ?? ariaInvalid}
          onClick={event => {
            onClick?.(event)
            if (event.defaultPrevented) return
            if (!open && event.detail === 0) focusOnOpen.current = 'first'
            setOpen(current => !current)
          }} onKeyDown={event => {
            onKeyDown?.(event)
            if (event.defaultPrevented) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              focusOnOpen.current = event.key === 'ArrowUp' ? 'last' : 'first'
              if (open) {
                const inputs = panelRef.current?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:not(:disabled)')
                ;(event.key === 'ArrowUp' ? inputs?.[inputs.length - 1] : inputs?.[0])?.focus()
                focusOnOpen.current = null
              } else setOpen(true)
            }
          }}>
          <span className="lf-multi__value">{selected.length ? selected.map(labelForValue).join('、') : placeholder}</span>
        </button>
        {open && !disabled && <PopupPortal anchorRef={triggerRef}><div ref={panelRef} id={panelId} role="group" aria-labelledby={`${panelId}-title`}
          className="lf-multi__panel" style={position ?? { visibility: 'hidden' }} onKeyDown={event => exitPopupOnTab(event, triggerRef.current, () => setOpen(false))}>
          <span id={`${panelId}-title`} className="lf-multi__sr-only">{label}の候補</span>
          <div className="lf-multi__options">{loading ? <p role="status">選択肢を読み込み中です。</p>
            : loadError ? <p>{loadError}</p>
              : available.length ? available.map(option => <Checkbox key={option.value}
                id={`${controlId}-option-${encodeURIComponent(option.value)}`} label={option.label}
                value={option.value} checked={selected.includes(option.value)}
                disabled={limit !== undefined && limit > 1 && selected.length >= limit && !selected.includes(option.value)}
                aria-describedby={countId} onChange={event => commit(changeSelection(selected, option.value, event.currentTarget.checked, limit))} />)
                : <p>{emptyMessage}</p>}</div>
          <div className="lf-multi__summary">
            <span aria-hidden="true">{selected.length}{limit === undefined ? '' : ` / ${limit}`}個選択中</span>
            {selected.length > 0 && <button type="button" disabled={busy} onClick={() => commit([])}
              aria-label={`${label}の選択をすべて解除`}>すべて解除</button>}
          </div>
        </div></PopupPortal>}
        <p id={countId} role="status" className="lf-multi__sr-only">{selected.length}{limit === undefined ? '' : ` / ${limit}`}個選択中
          {limit === 1 ? '。別の項目を選ぶと置き換わります。' : limit !== undefined && selected.length >= limit ? '。追加するには選択済みの項目を解除してください。' : ''}</p>
        {required && <span id={requiredId} className="lf-multi__sr-only">必須項目です。</span>}
        {loading && <p className="lf-multi__note" role="status">選択肢を読み込み中です。</p>}
        {name && selected.map(item => <input key={item} type="hidden" name={name} value={item} disabled={disabled} form={form} />)}
      </>}
    </FormField>
  </div>
})
