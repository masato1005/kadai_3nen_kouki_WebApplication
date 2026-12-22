import type { CreateLossReport } from '../../api/lossReportTypes'
import type { CascadingSelection } from '../../components/ui/CascadingSelect'

const emptySelection: CascadingSelection = { parentValue: '', childValues: [] }
export const emptyDraft = {
  classification: emptySelection, location: emptySelection,
  colorIds: [] as string[], lostDay: '', lostPlace: '', memo: '',
}

export type LossReportDraft = typeof emptyDraft

export function lossReportErrors(draft: LossReportDraft) {
  const { classification, lostPlace } = draft
  const categoryError = !classification.parentValue ? 'カテゴリを選択してください。' : ''
  const placeError = [...lostPlace].length > 50 ? '具体的な場所は50文字以内で入力してください。' : ''
  return { categoryError, placeError }
}

export function lossReportPayload(draft: LossReportDraft): CreateLossReport {
  const { classification, location, colorIds, lostDay, lostPlace, memo } = draft
  return {
    categoryId: Number(classification.parentValue), subcategoryId: Number(classification.childValues[0]) || null,
    colorIds: colorIds.map(Number), lostDay: lostDay || null, buildingId: Number(location.parentValue) || null,
    floorId: Number(location.childValues[0]) || null, lostPlace: lostPlace.trim() || null, memo: memo.trim() || null,
  }
}

