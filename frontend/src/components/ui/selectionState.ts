/** Shared selection rules. External invalid values are reported, never silently truncated. */
export function uniqueValues(values: readonly string[]): string[] {
  return [...new Set(values)]
}

export function selectionLimit(maximum?: number): number | undefined {
  if (maximum !== undefined && (!Number.isInteger(maximum) || maximum < 1)) {
    throw new RangeError('maxSelections must be a positive integer or undefined')
  }
  return maximum
}

export function changeSelection(current: readonly string[], value: string, checked: boolean, maximum?: number): string[] {
  const values = uniqueValues(current)
  const limit = selectionLimit(maximum)
  if (!checked) return values.filter(item => item !== value)
  if (values.includes(value)) return values
  if (limit === 1) return [value]
  if (limit !== undefined && values.length >= limit) return values
  return [...values, value]
}

export function sameSelection(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}
