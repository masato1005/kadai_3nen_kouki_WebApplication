import { useCallback, useEffect, useRef, useState } from 'react'
import { AuthApiError, authErrorMessage } from '../../api/studentAuth'
import { getPublicItem } from '../../api/studentItems'
import type { StudentItemDetail } from '../../api/studentItems'
export function usePublicItemWatch(onUnavailable: () => void, refreshSession: () => Promise<void>, unavailableMessage = 'この拾得物は現在閲覧できません。ブックマーク一覧を更新します。') {
  const [detail, setDetail] = useState<StudentItemDetail | null>(null)
  const [loading, setLoading] = useState(false), [error, setError] = useState('')
  const active = useRef<{ stopped: boolean; busy: boolean; timer?: ReturnType<typeof setTimeout>; check?: () => Promise<void> } | null>(null)
  const mounted = useRef(false), callbacks = useRef({ onUnavailable, refreshSession, unavailableMessage })
  useEffect(() => { callbacks.current = { onUnavailable, refreshSession, unavailableMessage } }, [onUnavailable, refreshSession, unavailableMessage])
  const stop = useCallback(() => { if (active.current) { active.current.stopped = true; clearTimeout(active.current.timer) }; active.current = null }, [])
  useEffect(() => {
    mounted.current = true
    const focus = () => { if (document.visibilityState !== 'hidden') void active.current?.check?.() }
    window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus)
    return () => { mounted.current = false; stop(); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus) }
  }, [stop])
  const close = useCallback(() => { stop(); setDetail(null); setLoading(false) }, [stop])
  async function open(itemId: number) {
    if (active.current?.busy) return
    stop(); setDetail(null); setError(''); setLoading(true)
    const session: NonNullable<typeof active.current> = { stopped: false, busy: false }
    active.current = session
    const current = () => mounted.current && active.current === session && !session.stopped
    session.check = async () => {
      if (!current() || session.busy) return
      session.busy = true; clearTimeout(session.timer)
      try {
        const value = await getPublicItem(itemId)
        if (current()) setDetail(previous => {
          const next = { ...value, images: value.images.map(image => ({ ...image, url: previous?.images.find(old => old.imageId === image.imageId)?.url ?? image.url })) }
          return JSON.stringify(next) === JSON.stringify(previous) ? previous : next
        })
      } catch (failure) {
        if (!current()) return
        stop(); setDetail(null)
        setError(failure instanceof AuthApiError && failure.status === 404 ? callbacks.current.unavailableMessage : authErrorMessage(failure))
        if (failure instanceof AuthApiError && failure.status === 404) callbacks.current.onUnavailable()
        if (failure instanceof AuthApiError && failure.status === 401) void callbacks.current.refreshSession()
      } finally {
        session.busy = false
        if (mounted.current && (!active.current || active.current === session)) setLoading(false)
        if (current()) session.timer = setTimeout(() => { void session.check?.() }, 5000)
      }
    }
    await session.check()
  }
  return { detail, loading, error, open, close }
}
