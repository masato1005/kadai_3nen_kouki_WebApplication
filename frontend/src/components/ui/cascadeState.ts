/** Shared by native CascadingSelect and the category-chip search layout. No business data. */
export function changeCascadeParent(parentValue: string, childValues: readonly string[], options: readonly { value: string; parentValue: string }[]) {
  const allowed = new Set(options.filter(option => option.parentValue === parentValue).map(option => option.value))
  return { parentValue, childValues: [...new Set(childValues)].filter(value => allowed.has(value)) }
}
