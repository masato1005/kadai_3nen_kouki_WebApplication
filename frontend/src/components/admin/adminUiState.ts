/** Presentation rules only. Limits/eligible rows are supplied by the caller. */
export function imageSelectionError(files: readonly { name: string; type: string; size: number }[], currentCount: number,
  { maxImages, maxFileBytes, accept = 'image/*' }: { maxImages?: number; maxFileBytes?: number; accept?: string }) {
  if (maxImages !== undefined && currentCount + files.length > Math.max(0, Math.floor(maxImages))) return `画像は最大${Math.max(0, Math.floor(maxImages))}枚です。`
  const formats = accept.split(',').map(value => value.trim().toLowerCase()).filter(Boolean)
  for (const file of files) {
    if (!file.type.startsWith('image/')) return '画像ファイルを選択してください。'
    const valid = formats.length === 0 || formats.some(format => format.startsWith('.') ? file.name.toLowerCase().endsWith(format)
      : format.endsWith('/*') ? file.type.startsWith(format.slice(0, -1)) : file.type === format)
    if (!valid) return '指定された形式の画像を選択してください。'
    if (maxFileBytes !== undefined && file.size > maxFileBytes) return '画像のファイルサイズが上限を超えています。'
  }
  return undefined
}

export function tableSelection(selected: readonly number[], eligible: readonly number[]) {
  const values = new Set(selected), targets = [...new Set(eligible)]
  const count = targets.filter(id => values.has(id)).length
  return { count, all: targets.length > 0 && count === targets.length, mixed: count > 0 && count < targets.length }
}
export function changeTableSelection(selected: readonly number[], targets: readonly number[], checked: boolean) {
  const next = new Set(selected)
  for (const id of targets) { if (checked) next.add(id); else next.delete(id) }
  return [...next]
}
