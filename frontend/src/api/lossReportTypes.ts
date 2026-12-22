export type CreateLossReport = {
  categoryId: number
  subcategoryId: number | null
  colorIds: number[]
  lostDay: string | null
  buildingId: number | null
  floorId: number | null
  lostPlace: string | null
  memo: string | null
}
export type ReportStatus = '捜索中' | '捜索終了'
export type ReportCard = {
  reportId: number; category: string; subcategory: string | null; colors: string[]
  buildingName: string | null; floorName: string | null
  status: ReportStatus; createdAt: string; similarCount: number
}
export type ReportPage = {
  items: ReportCard[]; page: number; size: 12; totalElements: number; totalPages: number
}
export type ReportDetail = {
  reportId: number; lostDay: string | null; lostPlace: string | null; memo: string | null
  status: ReportStatus
}
type Identity = { itemId: number; itemNo: number; academicYear: number }
export type Candidate = Identity & (
  { displayState: 'PUBLIC_HELD'; available: true; category: string; subcategory: string | null; colors: string[]; thumbnailImageId: number; thumbnailUrl: string } |
  { displayState: 'PRIVATE_HELD' | 'NOT_HELD'; available: false }
)
export type ClosureReason = { id: number; name: string }
