import { AuthApiError, request } from './studentAuth'

import type { ItemOptions, NamedOption } from './itemOptionTypes'
export type { ItemOptions, NamedOption } from './itemOptionTypes'
function record(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value) }
function named(value: unknown): value is NamedOption {
  return record(value) && Number.isInteger(value.id) && Number(value.id) > 0 && Number(value.id) <= 2147483647 && typeof value.name === 'string' && Boolean(value.name.trim())
}
export function parseItemOptions(value: unknown): ItemOptions {
  if (!record(value)) throw new AuthApiError('response')
  for (const key of ['categories', 'subcategories', 'colors', 'buildings', 'floors'] as const) {
    const rows = value[key]
    if (!Array.isArray(rows) || !rows.every(named) || new Set(rows.map(row => row.id)).size !== rows.length) throw new AuthApiError('response')
  }
  const options = value as unknown as ItemOptions
  if (options.subcategories.some(row => !options.categories.some(parent => parent.id === row.categoryId))
    || options.floors.some(row => !options.buildings.some(parent => parent.id === row.buildingId))) throw new AuthApiError('response')
  return options
}
export async function getItemOptions(signal?: AbortSignal): Promise<ItemOptions> {
  return parseItemOptions(await request('/api/items/options', { signal }))
}
