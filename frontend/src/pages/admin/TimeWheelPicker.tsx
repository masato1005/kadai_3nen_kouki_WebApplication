import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { AppButton } from '../../components/CustomButton'
import { foundTimeSlotOptions } from './foundTimeSlots'
import './TimeWheelPicker.css'

const rowHeight = 48
const indexOf = (value: string) => Math.max(0, foundTimeSlotOptions.findIndex(option => option.value === value))
const bounded = (index: number) => Math.max(0, Math.min(foundTimeSlotOptions.length - 1, index))

export interface TimeWheelHandle { finish: () => void }
interface TimeWheelProps {
  id: string
  value: string
  onChange: (value: string) => void
  onDone: () => void
  onUnset: () => void
  listRef: RefObject<HTMLDivElement | null>
  height: number
}

/** A-01's optional hour slot. Native touch scrolling + snap; no synthetic drag handling. */
export const TimeWheelPicker = forwardRef<TimeWheelHandle, TimeWheelProps>(function TimeWheelPicker(
  { id, value, onChange, onDone, onUnset, listRef, height }, ref,
) {
  const [selection, setSelection] = useState({ value, index: indexOf(value) })
  if (selection.value !== value) setSelection({ value, index: indexOf(value) })
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const touching = useRef(false)
  const current = useRef({ value, onChange })
  useLayoutEffect(() => { current.current = { value, onChange } }, [value, onChange])

  function cancelTimer() { clearTimeout(timer.current); timer.current = undefined }
  function choose(index: number) {
    cancelTimer()
    const next = bounded(index), option = foundTimeSlotOptions[next]
    if (listRef.current) listRef.current.scrollTop = next * rowHeight
    setSelection({ value: current.current.value, index: next })
    if (option.value !== current.current.value) {
      current.current.onChange(option.value)
      current.current = { ...current.current, value: option.value }
    }
  }
  function finish() {
    if (listRef.current) choose(Math.round(listRef.current.scrollTop / rowHeight))
  }
  function schedule() {
    cancelTimer()
    if (!touching.current) timer.current = setTimeout(finish, 180)
  }
  useImperativeHandle(ref, () => ({ finish }))
  useLayoutEffect(() => {
    cancelTimer()
    if (listRef.current) listRef.current.scrollTop = indexOf(value) * rowHeight
  }, [value, height, listRef])
  useEffect(() => {
    const element = listRef.current
    // scrollend is not available in older Safari; the idle timer remains the fallback.
    const settled = () => { if (!touching.current) finish() }
    element?.addEventListener('scrollend', settled)
    return () => { element?.removeEventListener('scrollend', settled) }
  })
  useEffect(() => () => { clearTimeout(timer.current) }, [])

  return <>
    <div className="a01-time-wheel" style={{ '--a01-wheel-height': `${height}px` } as CSSProperties}>
      <div className="a01-time-wheel__center" aria-hidden="true" />
      <div ref={listRef} id={`${id}-list`} className="a01-time-wheel__list" role="listbox" aria-label="時間帯"
        aria-orientation="vertical" aria-activedescendant={`${id}-slot-${selection.index}`} tabIndex={0}
        onScroll={event => {
          setSelection({ value, index: bounded(Math.round(event.currentTarget.scrollTop / rowHeight)) })
          schedule()
        }}
        onTouchStart={() => { touching.current = true; cancelTimer() }}
        onTouchEnd={() => { touching.current = false; schedule() }}
        onTouchCancel={() => { touching.current = false; schedule() }}
        onKeyDown={event => {
          const moves: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }
          if (event.key in moves) { event.preventDefault(); choose(selection.index + moves[event.key]) }
          else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); choose(event.key === 'Home' ? 0 : foundTimeSlotOptions.length - 1) }
          else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onDone() }
        }}>
        {foundTimeSlotOptions.map((option, index) => <div key={option.value} id={`${id}-slot-${index}`} role="option"
          aria-selected={selection.index === index} className="a01-time-wheel__option"
          onClick={() => { choose(index); listRef.current?.focus({ preventScroll: true }) }}>{option.label}</div>)}
      </div>
    </div>
    <div className="a01-time-wheel__actions">
      <AppButton label="未選択にする" variant="outline" size="compact" onClick={() => { cancelTimer(); onUnset() }} />
      <AppButton label="決定" size="compact" onClick={onDone} />
    </div>
  </>
})
