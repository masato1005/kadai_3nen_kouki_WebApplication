import { useLayoutEffect, useRef, useState } from 'react'
import { FormField } from '../../components/ui/FormField'
import { Popover } from '../../components/ui/Popover'
import { foundTimeSlotOptions } from './foundTimeSlots'
import { TimeWheelPicker } from './TimeWheelPicker'
import type { TimeWheelHandle } from './TimeWheelPicker'

/** Empty string is optional/unselected; '0' is the actual midnight hour. */
export function FoundTimeField({ id, value, onChange, disabled, error }: {
  id: string; value: string; onChange: (value: string) => void; disabled: boolean; error?: string
}) {
  const [open, setOpen] = useState(false)
  const [space, setSpace] = useState({ placement: 'below' as 'below' | 'above', height: 240 })
  const anchor = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null), wheel = useRef<TimeWheelHandle>(null)
  const visible = open && !disabled
  useLayoutEffect(() => {
    if (!visible) return
    function measure() {
      const r = anchor.current?.getBoundingClientRect(), viewport = window.visualViewport
      if (!r) return
      const top = viewport?.offsetTop ?? 0, bottom = top + (viewport?.height ?? innerHeight)
      const above = r.top - top - 12, below = bottom - r.bottom - 12
      const placement = above > below ? 'above' : 'below'
      const height = Math.max(48, Math.min(240, Math.max(above, below) - 79))
      setSpace(previous => previous.placement === placement && previous.height === height ? previous : { placement, height })
    }
    measure()
    window.addEventListener('resize', measure); window.addEventListener('scroll', measure, true)
    window.visualViewport?.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true)
      window.visualViewport?.removeEventListener('resize', measure)
    }
  }, [visible])
  function close() { wheel.current?.finish(); setOpen(false) }
  function done() { close(); anchor.current?.focus({ preventScroll: true }) }
  return <>
    <FormField id={id} label="拾得時間" error={error} describedBy={`${id}-value`}>
      {field => <button id={field.id} aria-invalid={field['aria-invalid']} aria-describedby={field['aria-describedby']} ref={anchor} type="button" className="lf-form-control a01-time-trigger" data-empty={!value}
        disabled={disabled} aria-haspopup="dialog" aria-expanded={visible} aria-controls={visible ? `${id}-popup` : undefined}
        onClick={() => visible ? close() : setOpen(true)}>
        <span id={`${id}-value`}>{foundTimeSlotOptions.find(option => option.value === value)?.label ?? '未選択'}</span>
      </button>}
    </FormField>
    <Popover open={visible} anchorRef={anchor} initialFocusRef={list} onClose={close} id={`${id}-popup`} label="拾得時間の選択"
      width={300} placement={space.placement} className="a01-time-popover" closeWhenAnchorHidden>
      <TimeWheelPicker ref={wheel} id={id} value={value} onChange={onChange} listRef={list} height={space.height} onDone={done}
        onUnset={() => { onChange(''); setOpen(false); anchor.current?.focus({ preventScroll: true }) }} />
    </Popover>
  </>
}
