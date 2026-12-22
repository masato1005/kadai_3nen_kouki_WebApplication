import type { ItemOptions, NamedOption } from '../../api/itemOptions'
import { CascadingSelect } from '../../components/ui/CascadingSelect'
import { FormField } from '../../components/ui/FormField'
import { Input } from '../../components/ui/Input'
import { MultiSelect } from '../../components/ui/MultiSelect'
import { Textarea } from '../../components/ui/Textarea'
import { lossReportErrors } from './lossReportDraft'
import type { LossReportDraft } from './lossReportDraft'

const selectOptions = (rows: NamedOption[]) => rows.map(row => ({ value: String(row.id), label: row.name }))
const optionName = (rows: NamedOption[], id: string) => rows.find(row => String(row.id) === id)?.name
export function LossReportSummary({ options, draft }: { options: ItemOptions; draft: LossReportDraft }) {
  const { classification, location, colorIds, lostDay, lostPlace, memo } = draft
  const summary = [
    ['カテゴリ', optionName(options.categories, classification.parentValue)],
    ['サブカテゴリ', optionName(options.subcategories, classification.childValues[0])],
    ['色', options.colors.filter(row => colorIds.includes(String(row.id))).map(row => row.name).join('、')],
    ['紛失日', lostDay],
    ['紛失場所', [optionName(options.buildings, location.parentValue),
      optionName(options.floors, location.childValues[0]), lostPlace.trim()].filter(Boolean).join(' ')],
    ['特徴', memo.trim()],
  ]

  return <dl>{summary.filter(([, value]) => value).map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

export function LossReportFields({ options, draft, validated, update }: {
  options: ItemOptions
  draft: LossReportDraft
  validated: boolean
  update: (change: Partial<LossReportDraft>) => void
}) {
  const { classification, location, colorIds, lostDay, lostPlace, memo } = draft
  const { categoryError, placeError } = lossReportErrors(draft)
  return <>
    <div className="s03-classification">
      <CascadingSelect presentation="flyout" legend="分類" options={selectOptions(options.categories)}
        childOptions={options.subcategories.map(row => ({ value: String(row.id), label: row.name, parentValue: String(row.categoryId) }))}
        value={classification} allowParentClear parentPlaceholder="未選択" childPlaceholder="未選択"
        parentError={validated ? categoryError : undefined} onChange={value => update({ classification: value })} />
      <MultiSelect id="s03-colors" label="色" options={selectOptions(options.colors)} value={colorIds} placeholder="未選択"
        onChange={value => update({ colorIds: value })} />
    </div>

    <section className="s03-memo" aria-labelledby="s03-memo-title">
      <h2 id="s03-memo-title">自分用メモ</h2>
      <p>あなただけに表示され、候補の選定には使われません</p>
      <FormField label="紛失日" className="s03-date">
        {field => <div className="lf-search-filter__date">
          <Input {...field} type="date" value={lostDay} data-empty={!lostDay}
            onChange={event => update({ lostDay: event.currentTarget.value })} />
          {!lostDay && <span aria-hidden="true">未選択</span>}
        </div>}
      </FormField>
      <div className="s03-place">
        <CascadingSelect presentation="flyout" legend="紛失場所" parentLabel="号館" childLabel="階"
          options={selectOptions(options.buildings)}
          childOptions={options.floors.map(row => ({ value: String(row.id), label: row.name, parentValue: String(row.buildingId) }))}
          value={location} required={false} allowParentClear parentPlaceholder="号館" childPlaceholder="階"
          onChange={value => update({ location: value })} />
        <FormField label="具体的な場所" error={validated ? placeError : undefined}>
          {field => <Input {...field} placeholder="場所" value={lostPlace} onChange={event => update({ lostPlace: event.currentTarget.value })} />}
        </FormField>
      </div>
      <FormField label="特徴" className="s03-features" hint="特徴や機種などを記載してください">
        {field => <Textarea {...field} rows={2} placeholder="特徴を入力してください" value={memo} onChange={event => update({ memo: event.currentTarget.value })} />}
      </FormField>
    </section>
  </>
}
