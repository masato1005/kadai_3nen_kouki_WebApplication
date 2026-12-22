import type { ItemOptions } from '../../api/itemOptions'
export const registrationOptions: ItemOptions = {
  categories: [{ id: 1, name: '電子機器' }, { id: 2, name: '衣類' }, { id: 3, name: '書籍' }],
  subcategories: [{ id: 11, categoryId: 1, name: 'USBメモリ' }, { id: 12, categoryId: 1, name: 'ワイヤレスイヤホン' }, { id: 21, categoryId: 2, name: 'パーカー' }],
  colors: [{ id: 1, name: '黒' }, { id: 2, name: '白' }, { id: 3, name: '青' }, { id: 4, name: '緑' }],
  buildings: [{ id: 1, name: '1号館' }, { id: 2, name: '2号館' }],
  floors: [{ id: 11, buildingId: 1, name: '1階' }, { id: 12, buildingId: 1, name: '2階' }, { id: 21, buildingId: 2, name: '5階' }],
}
