import { useEffect, useRef, useState } from 'react'
import { reissueImageUrl } from '../../api/studentItems'
type ImageStatus = { url: string; retried: boolean; error: boolean; retryKey: number }
export function useItemImages() {
  const [images, setImages] = useState<Record<number, ImageStatus>>({})
  const attempted = useRef(new Set<number>()), mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  async function retryImage(imageId: number) {
    if (attempted.current.has(imageId)) return
    attempted.current.add(imageId)
    setImages(value => ({ ...value, [imageId]: { url: '', retried: true, error: false, retryKey: 0 } }))
    try {
      const url = await reissueImageUrl(imageId)
      if (mounted.current) setImages(value => ({ ...value, [imageId]: { url, retried: true, error: false, retryKey: 1 } }))
    } catch {
      if (mounted.current) setImages(value => ({ ...value, [imageId]: { url: '', retried: true, error: true, retryKey: 0 } }))
    }
  }
  return { images, retryImage }
}
