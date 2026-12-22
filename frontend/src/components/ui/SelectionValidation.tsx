import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

interface SelectionValidationProps {
  hasSelection: boolean
  required?: boolean
  disabled?: boolean
  message: string
  form?: string
  onInvalid: (shouldFocus: boolean) => void
  onReset: () => void
}

/** Private bridge to native constraint validation. Not an additional focus/submit control. */
export function SelectionValidation({ hasSelection, required, disabled, message, form, onInvalid, onReset }: SelectionValidationProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const latest = useRef({ hasSelection, disabled, message })
  const project = useCallback(() => {
    const input = inputRef.current
    if (!input) return
    input.value = latest.current.hasSelection ? 'selected' : ''
    input.setCustomValidity(latest.current.disabled ? '' : latest.current.message)
  }, [])
  useLayoutEffect(() => {
    latest.current = { hasSelection, disabled, message }
    project()
  })
  useEffect(() => {
    const owner = inputRef.current?.form
    const reset = () => { onReset(); queueMicrotask(project) }
    owner?.addEventListener('reset', reset)
    return () => owner?.removeEventListener('reset', reset)
  }, [form, onReset, project])
  return <input ref={inputRef} className="lf-selection-validation" type="text" tabIndex={-1}
    aria-hidden="true" autoComplete="off" required={required} disabled={disabled} form={form}
    onInvalid={event => {
      event.preventDefault()
      const first = event.currentTarget.form?.querySelector('input:invalid, select:invalid, textarea:invalid')
      onInvalid(!first || first === event.currentTarget)
    }} />
}
