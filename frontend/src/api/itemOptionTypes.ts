export interface NamedOption { id: number; name: string }
export interface ItemOptions {
  categories: NamedOption[]
  subcategories: (NamedOption & { categoryId: number })[]
  colors: NamedOption[]
  buildings: NamedOption[]
  floors: (NamedOption & { buildingId: number })[]
}
