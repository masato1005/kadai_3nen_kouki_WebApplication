import { createItemView } from '../../components/items/itemModel'
import type { ItemContext, ItemView } from '../../components/items/itemModel'
import type { ItemImageProps } from '../../components/items/ItemImage'
import placeholder from '../../components/items/assets/reference-placeholder.png'

export const categoryOptions = [{ value: '1', label: '電子機器' }, { value: '2', label: '充電器' }, { value: '3', label: '書籍' }]
export const subcategoryOptions = [{ value: '2', parentValue: '1', label: 'USBメモリ' }, { value: '3', parentValue: '1', label: 'PC周辺機器' }, { value: '4', parentValue: '2', label: 'Type-C' }]
export const colorOptions = ['黒', '白', 'ネイビー', 'グレー', 'レッド', 'ブルー'].map((label, index) => ({ value: String(index + 1), label }))
export interface ItemFixture { node: string; label: string; item: ItemView; context: ItemContext; bookmarked: boolean; imageState?: ItemImageProps['state'] }
const definitions: Array<[string, string, ItemView['displayState'], ItemContext, boolean]> = [
  ['10463:1757','取扱終了・管理者', 'NOT_HELD', 'adminPreview', false],
  ['10463:1769','取扱終了・遺失物候補', 'NOT_HELD', 'candidate', false],
  ['10463:1785','取扱終了・ブックマーク済', 'NOT_HELD', 'bookmark', true],
  ['10463:1800','非公開・管理者', 'PRIVATE_HELD', 'adminPreview', false],
  ['10463:1812','非公開・遺失物候補', 'PRIVATE_HELD', 'candidate', false],
  ['10463:1828','非公開・ブックマーク済', 'PRIVATE_HELD', 'bookmark', true],
  ['10463:1843','非公開・デフォルト', 'PRIVATE_HELD', 'search', false],
  ['10463:1858','公開・管理者', 'PUBLIC_HELD', 'adminPreview', false],
  ['10463:1866','公開・遺失物候補', 'PUBLIC_HELD', 'candidate', false],
  ['10463:1878','公開・ブックマーク済', 'PUBLIC_HELD', 'bookmark', true],
  ['10463:1889','公開・デフォルト', 'PUBLIC_HELD', 'search', false],
]
export const itemFixtures: ItemFixture[] = definitions.map(([node, label, displayState, context, bookmarked], index) => ({
  node, label, context, bookmarked,
  item: createItemView({ itemId: 1500 + index, itemNo: 1100 + index, academicYear: 2026, displayState,
    category: displayState === 'PUBLIC_HELD' ? 'カテゴリ' : '非公開分類_漏洩検出',
    subcategory: displayState === 'PUBLIC_HELD' ? 'サブカテゴリ' : '非公開詳細_漏洩検出',
    colors: displayState === 'PUBLIC_HELD' ? ['色'] : ['非公開色_漏洩検出'],
    // Deliberately dirty synthetic input tests the whitelist. No real private information.
    photo: { src: displayState === 'PUBLIC_HELD' ? placeholder : '/ui06-private-photo-should-not-load.png?private-secret=fixture', alt: displayState === 'PUBLIC_HELD' ? '写真の表示見本' : '非公開写真_漏洩検出' },
  }),
}))
export const detailFixtures = [
  ['10463:1567',0], ['10463:1589',1], ['10463:1610',2], ['10463:1631',3],
  ['10463:1652',7], ['10463:1670',5], ['10463:1693',9], ['10463:1713',6], ['10463:1736',10],
].map(([node, index]) => ({ ...itemFixtures[Number(index)], node: String(node) }))

// These captions distinguish preview cases only. NOT_HELD itself exposes no underlying status.
export const availabilityComparisonFixtures: Array<ItemFixture & { key: string }> = [
  { key: 'public', node: '', label: '公開・保管中', context: 'search', bookmarked: false,
    item: createItemView({ itemId: 2101, itemNo: 1201, academicYear: 2026, displayState: 'PUBLIC_HELD',
      category: '電子機器', subcategory: 'USBメモリ', colors: ['黒'], photo: { src: placeholder, alt: '写真の表示見本' } }) },
  ...([
    ['private', '非公開・保管中', 'PRIVATE_HELD'],
    ['planned', '処分予定', 'NOT_HELD'],
    ['returned', '返却済み', 'NOT_HELD'],
    ['disposed', '処分済み', 'NOT_HELD'],
  ] as const).map(([key, label, displayState], index) => ({ key, node: '', label, context: 'search' as const, bookmarked: false,
    item: createItemView({ itemId: 2102 + index, itemNo: 1202 + index, academicYear: 2026, displayState }) })),
]
