export function paginationState(page: number, totalPages: number) {
  const total = Number.isFinite(totalPages) ? Math.max(0, Math.trunc(totalPages)) : 0
  const current = Number.isFinite(page) ? Math.min(Math.max(0, Math.trunc(page)), Math.max(0, total - 1)) : 0
  const indices = new Set<number>()
  if (total > 0) {
    indices.add(0); indices.add(total - 1)
    const start = Math.max(0, Math.min(current - 1, total - 3))
    for (let i = start; i < Math.min(total, start + 3); i++) indices.add(i)
  }
  const pages: Array<number | 'gap'> = []
  for (const index of [...indices].sort((a, b) => a - b)) {
    const previous = pages.at(-1)
    if (typeof previous === 'number' && index - previous > 1) {
      if (index - previous === 2) pages.push(previous + 1)
      else pages.push('gap')
    }
    pages.push(index)
  }
  return { total, current, pages }
}
