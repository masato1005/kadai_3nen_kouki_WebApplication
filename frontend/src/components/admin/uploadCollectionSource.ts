import { createObjectUrlSource } from './objectUrlSource'
import type { UploadImage } from './ImageUpload'

export function createUploadCollectionSource(images: readonly UploadImage[], urls: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'> = URL) {
    const files = images.map(image => createObjectUrlSource(image.file, urls))
    let snapshot: { id: string; src: string; alt: string }[] = []
    const listeners = new Set<() => void>()
    let releases: (() => void)[] = []
    function update() {
      const next = images.map((image, i) => ({ id: image.id, src: image.file ? files[i].getSnapshot() ?? '' : image.src, alt: image.alt ?? `${i + 1}枚目の選択画像` }))
      if (next.some((row, i) => row.src !== snapshot[i]?.src)) snapshot = next
    }
    return {
      getSnapshot: () => snapshot,
      subscribe(listener: () => void) {
        listeners.add(listener)
        if (listeners.size === 1) releases = files.map(file => file.subscribe(() => { update(); listeners.forEach(notify => notify()) }))
        update(); listener()
        return () => {
          listeners.delete(listener)
          if (!listeners.size) { releases.forEach(release => release()); releases = []; snapshot = [] }
        }
      },
    }
}
