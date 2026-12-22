/** Allocate only after commit (subscribe), release when the last view unsubscribes. */
export function createObjectUrlSource(file?: Blob, urls: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'> = URL) {
  let src: string | undefined
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => src,
    subscribe(listener: () => void) {
      if (file && !src) src = urls.createObjectURL(file)
      listeners.add(listener)
      listener()
      return () => {
        listeners.delete(listener)
        if (!listeners.size && src) { urls.revokeObjectURL(src); src = undefined }
      }
    },
  }
}
