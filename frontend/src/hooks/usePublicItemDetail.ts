import { useCallback, useEffect, useRef, useState } from 'react'
import { AuthApiError, authErrorMessage } from '../api/studentAuth'
import { getPublicItem } from '../api/studentItems'
import type { CatalogueAudience, StudentItemDetail } from '../api/studentItems'

export const DETAIL_RECHECK_MS = 5000
type Session = {
  itemId: number; stopped: boolean; inFlight: boolean
  timer?: ReturnType<typeof setTimeout>; controller?: AbortController
  check?: () => Promise<void>
}
function stop(session: Session | null) {
  if (!session) return
  session.stopped = true
  clearTimeout(session.timer)
  session.controller?.abort()
}

/** Revalidate only an open detail; each session owns its requests and timer. */
export function usePublicItemDetail({ audience, enabled, onUnavailable, refreshSession }: {
  audience: CatalogueAudience; enabled: boolean
  onUnavailable: () => void; refreshSession: () => Promise<void>
}) {
  const [detail, setDetail] = useState<StudentItemDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const current = useRef<Session | null>(null)
  const mounted = useRef(false)
  const callbacks = useRef({ onUnavailable, refreshSession })
  useEffect(() => { callbacks.current = { onUnavailable, refreshSession } }, [onUnavailable, refreshSession])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; stop(current.current); current.current = null }
  }, [audience, enabled])

  const close = useCallback(() => {
    stop(current.current); current.current = null
    setDetail(null); setLoading(false)
  }, [])
  const open = useCallback(async (itemId: number) => {
    if (!enabled || !mounted.current || current.current?.inFlight) return
    stop(current.current)
    const session: Session = { itemId, stopped: false, inFlight: false }
    current.current = session
    setDetail(null); setLoading(true); setError('')
    const active = () => mounted.current && current.current === session && !session.stopped
    let initial = true
    session.check = async () => {
      if (!active() || session.inFlight) return
      clearTimeout(session.timer)
      session.inFlight = true
      session.controller = new AbortController()
      try {
        const value = await getPublicItem(itemId, audience, session.controller.signal)
        if (!active()) return
        // A signed URL can change on every read. Keep URLs for unchanged image IDs:
        // API-10 remains responsible for explicit retries, without remounting photos.
        setDetail(previous => {
          if (!previous) return value
          const next = { ...value, images: value.images.map(image => ({
            ...image, url: previous.images.find(old => old.imageId === image.imageId)?.url ?? image.url,
          })) }
          return JSON.stringify(previous) === JSON.stringify(next) ? previous : next
        })
      } catch (failure) {
        if (!active()) return
        const unavailable = failure instanceof AuthApiError && failure.status === 404
        stop(session); current.current = null
        setDetail(null)
        setError(unavailable ? 'この拾得物は現在閲覧できません。一覧を更新します。'
          : authErrorMessage(failure) + (initial ? '' : ' 最新の公開状態を確認できないため、詳細を閉じました。再度開いてお試しください。'))
        if (unavailable) callbacks.current.onUnavailable()
        if (failure instanceof AuthApiError && failure.status === 401) void callbacks.current.refreshSession()
      } finally {
        session.inFlight = false
        if (mounted.current && (current.current === session || current.current === null)) setLoading(false)
        initial = false
        if (active()) session.timer = setTimeout(() => { void session.check?.() }, DETAIL_RECHECK_MS)
      }
    }
    await session.check()
  }, [audience, enabled])

  useEffect(() => {
    const recheck = () => {
      if (document.visibilityState === 'hidden') return
      const session = current.current
      if (session && !session.inFlight) void session.check?.()
    }
    window.addEventListener('focus', recheck)
    document.addEventListener('visibilitychange', recheck)
    return () => {
      window.removeEventListener('focus', recheck)
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [])
  return { detail: enabled ? detail : null, setDetail, loading: enabled && loading, error, clearError: () => setError(''), open, close }
}
