import { createPortal } from 'react-dom'
import { useLayoutEffect, useState } from 'react'
import type { ReactNode, RefObject } from 'react'

/** Preserve theme and native-modal ownership while escaping clipped/translated field wrappers. */
export function PopupPortal({ anchorRef, children }: { anchorRef: RefObject<HTMLElement | null>; children: ReactNode }) {
  const [host, setHost] = useState<{ target: Element; theme?: string }>({ target: document.body })
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const target = anchor?.closest('dialog[open]') ?? document.body
    const theme = anchor?.closest('[data-ui-theme]')?.getAttribute('data-ui-theme') ?? undefined
    if (target !== host.target || theme !== host.theme) setHost({ target, theme })
  }, [anchorRef, host])
  return createPortal(<div className="ui-theme" data-ui-theme={host.theme} style={{ display: 'contents' }}>{children}</div>, host.target)
}
