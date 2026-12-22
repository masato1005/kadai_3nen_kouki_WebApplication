// src/components/items/SearchFilter.tsx
import { useId, useRef, useState, useEffect } from 'react'
import { AppButton } from '../CustomButton'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'
import { MultiSelect } from '../ui/MultiSelect'
import type { MultiSelectOption } from '../ui/MultiSelect'
import type { CascadingOption } from '../ui/CascadingSelect'
import { changeCascadeParent } from '../ui/cascadeState'
import { FormField } from '../ui/FormField'
import { Loading } from '../ui/Loading'
import { ErrorMessage } from '../ui/ErrorMessage'
import { CategoryChips } from './CategoryChips'
import { emptySearchValue, visibleSearchValue } from './searchModel'
import type { SearchFilterValue, SearchVariant } from './searchModel'
import searchIcon from './assets/search.png'
import collapseIcon from '../ui/assets/pagination-chevron.png'
import './SearchFilter.css'

export interface SearchFilterProps {
  variant: SearchVariant
  value: SearchFilterValue
  onChange: (value: SearchFilterValue) => void
  onSearch: (value: SearchFilterValue) => void
  onReset?: () => void
  categories: readonly MultiSelectOption[]
  subcategories: readonly CascadingOption[]
  colors: readonly MultiSelectOption[]
  buildings?: readonly MultiSelectOption[]
  floors?: readonly CascadingOption[]
  statuses?: readonly MultiSelectOption[]
  theme?: 'student' | 'admin'
  disabled?: boolean
  loading?: boolean
  error?: string
  optionsLoading?: boolean
  optionsError?: string
  onDraftChange?: (value: SearchFilterValue) => void
  onCollapsedChange?: (collapsed: boolean) => void
  defaultCollapsed?: boolean
  locationPair?: boolean
  singleStatus?: boolean
}

export function SearchFilter({
  variant,
  value,
  onChange,
  onSearch,
  onReset,
  categories,
  subcategories,
  colors,
  buildings = [],
  floors = [],
  statuses = [],
  theme,
  disabled = false,
  loading = false,
  error,
  optionsLoading = false,
  optionsError,
  defaultCollapsed = false, onDraftChange, onCollapsedChange,
  locationPair = false,
  singleStatus = false,
}: SearchFilterProps) {
  const id = useId()
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const filtersId = `search-${id}`
  const blocked = disabled || (loading && variant !== 'bookmarks')
  const optionBlocked = blocked || optionsLoading || Boolean(optionsError)

  // 画面内で一時的に保持するフォーム入力用の状態
  const [tempValue, setTempValue] = useState<SearchFilterValue>(value)
  const [subcategoryAttempted, setSubcategoryAttempted] = useState(false)
  const [itemNoError, setItemNoError] = useState('')

  // 親から渡される初期値が変わった場合に内部状態を同期
  useEffect(() => {
    setTempValue(value)
  }, [value])

  const categoryKnown = categories.some((option) => option.value === tempValue.categoryId)
  const children = subcategories.filter((option) => option.parentValue === tempValue.categoryId)
  const floorOptions = floors.filter((option) => option.parentValue === tempValue.buildingId)
  const studentSubcategoryBlocked = variant === 'student' && !categoryKnown
  const subcategoryError = studentSubcategoryBlocked && subcategoryAttempted
    ? '先にカテゴリを選択してください'
    : undefined

  // 選択変更時は即座に親に伝えず、内部の tempValue のみを更新する
  const change = (patch: Partial<SearchFilterValue>) => {
    if (!blocked) {
      const updated = visibleSearchValue(variant, { ...tempValue, ...patch })
      setTempValue(updated)
      if (variant === 'bookmarks') onChange(updated)
      onDraftChange?.(updated)
    }
  }

  // 単一選択用のセレクトフィールド生成用ヘルパー
  const selectField = (
    label: string,
    name: 'buildingId' | 'floorId',
    options: readonly MultiSelectOption[]
  ) => (
    <FormField id={`${id}-${name}`} label={label}>
      {(field) => (
        <Select
          {...field}
          disabled={optionBlocked || (name === 'floorId' && (!tempValue.buildingId || (locationPair && !options.length)))}
          value={tempValue[name]}
          options={[{ value: '', label: '未選択' }, ...options]}
          onChange={(event) =>
            name === 'buildingId'
              ? change({ buildingId: changeCascadeParent(event.currentTarget.value, [], floors).parentValue, floorId: '' })
              : change({ [name]: event.currentTarget.value })
          }
        />
      )}
    </FormField>
  )

  return (
    <form
      className={`lf-search-filter ${theme ? 'ui-theme' : ''}`}
      data-ui-theme={theme}
      data-search-variant={variant}
      aria-label={`${variant === 'admin' ? '管理者' : variant === 'bookmarks' ? 'ブックマーク' : '学生'}検索条件`}
      aria-busy={loading || optionsLoading || undefined}
      onSubmit={(event) => {
        event.preventDefault()
        if (!blocked) {
          if (variant === 'student') {
            const trimmedItemNo = tempValue.itemNo.trim()
            if (trimmedItemNo && !/^[0-9]+$/.test(trimmedItemNo)) {
              setItemNoError('半角数字で入力してください')
              return
            }
            if (trimmedItemNo && Number(trimmedItemNo) <= 0) {
              setItemNoError('1以上の半角数字で入力してください')
              return
            }
            setItemNoError('')
          }
          const finalValue = visibleSearchValue(variant, tempValue)
          if (locationPair && !floors.some(option => option.parentValue === finalValue.buildingId && option.value === finalValue.floorId)) finalValue.floorId = ''
          onChange(finalValue) // 検索ボタン押下時に初めて親の確定状態を更新
          onSearch(finalValue) // 親の検索コールバックを実行
        }
      }}
    >
      <button
        ref={toggleRef}
        className="lf-search-filter__toggle"
        type="button"
        aria-label={collapsed ? '検索条件を展開' : '検索条件を折り畳む'}
        aria-expanded={!collapsed}
        aria-controls={filtersId}
        onClick={() => { setCollapsed(!collapsed); onCollapsedChange?.(!collapsed) }}
      >
        {variant !== 'admin' && <span className="lf-search-filter__toggle-label">絞り込み設定</span>}
        <img src={collapseIcon} alt="" />
      </button>
      {collapsed && <p className="lf-search-filter__summary">絞り込み設定</p>}
      <div id={filtersId} hidden={collapsed} className="lf-search-filter__body">
        {variant !== 'bookmarks' && (
          <div className="lf-search-filter__number">
            <FormField
              id={`${id}-number`}
              label={variant === 'student' ? '忘れ物No.検索' : '拾得物ナンバー検索'}
              error={variant === 'student' ? itemNoError || undefined : undefined}
            >
              {(field) => (
                <div className="lf-search-filter__number-input">
                  <img src={searchIcon} alt="" />
                  <Input
                    {...field}
                    type="text"
                    inputMode="numeric"
                    pattern={variant === 'student' ? undefined : '[0-9]*'}
                    value={tempValue.itemNo}
                    disabled={blocked}
                    placeholder={variant === 'student' ? '数字で入力してください' : '拾得物ナンバーを入力'}
                    onChange={(event) => {
                      if (itemNoError) setItemNoError('')
                      change({ itemNo: event.currentTarget.value })
                    }}
                  />
                </div>
              )}
            </FormField>
          </div>
        )}
        <CategoryChips
          options={categories}
          value={tempValue.categoryId}
          disabled={optionBlocked}
          onChange={(categoryId) => {
            if (categoryId) setSubcategoryAttempted(false)
            const next = changeCascadeParent(categoryId, tempValue.subcategoryIds, subcategories)
            change({ categoryId: next.parentValue, subcategoryIds: next.childValues, ...(variant === 'bookmarks' && !categoryId ? { colorIds: [] } : {}) })
          }}
        />
        <div className="lf-search-filter__fields">
          <MultiSelect
            id={`${id}-subcategories`}
            label="サブカテゴリ"
            options={categoryKnown ? children : []}
            value={tempValue.subcategoryIds}
            onChange={(subcategoryIds) => change({ subcategoryIds })}
            disabled={optionBlocked || (variant !== 'student' && !categoryKnown)}
            error={subcategoryError}
            placeholder={!categoryKnown && variant !== 'bookmarks' ? '先にカテゴリを選択' : '未選択'}
            onClick={(event) => {
              if (studentSubcategoryBlocked) {
                event.preventDefault()
                setSubcategoryAttempted(true)
              }
            }}
            onKeyDown={(event) => {
              if (studentSubcategoryBlocked && (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault()
                setSubcategoryAttempted(true)
              }
            }}
          />
          <MultiSelect
            id={`${id}-colors`}
            label="色"
            options={colors}
            value={tempValue.colorIds}
            onChange={(colorIds) => change({ colorIds })}
            disabled={optionBlocked}
            placeholder="未選択"
          />
          {variant === 'admin' && (
            <>
              <FormField id={`${id}-from`} label="拾得日">
                {(field) => (
                  <Input
                    {...field}
                    type="date"
                    disabled={blocked}
                    value={tempValue.foundDay}
                    onChange={(event) => change({ foundDay: event.currentTarget.value })}
                  />
                )}
              </FormField>
              {locationPair ? <div className="lf-search-filter__location-pair">
                {selectField('号館', 'buildingId', buildings)}{selectField('階', 'floorId', floorOptions)}
              </div> : <>{selectField('号館', 'buildingId', buildings)}{selectField('階', 'floorId', floorOptions)}</>}
              
              {singleStatus ? <FormField id={`${id}-statuses`} label="ステータス">
                {field => <Select {...field} disabled={optionBlocked} value={tempValue.status[0] ?? ''}
                  options={[{ value: '', label: '未選択' }, ...statuses]}
                  onChange={event => change({ status: event.currentTarget.value ? [event.currentTarget.value] : [] })} />}
              </FormField> : <MultiSelect
                id={`${id}-statuses`}
                label="ステータス"
                options={statuses}
                value={tempValue.status}
                onChange={(status) => change({ status })}
                disabled={optionBlocked}
                placeholder="未選択"
              />}
            </>
          )}
          <div className="lf-search-filter__actions">
            <AppButton label="検索" type="submit" size="compact" loading={loading} disabled={blocked} />
            <button
              type="button"
              disabled={blocked}
              onClick={() => {
                const empty = emptySearchValue()
                setTempValue(empty)
                setSubcategoryAttempted(false)
                setItemNoError('')
                onChange(empty)
                onReset?.()
              }}
            >
              条件をクリア
            </button>
          </div>
        </div>
        {optionsLoading && <Loading message="選択肢を読み込み中です" />}
        <ErrorMessage
          message={
            error ||
            optionsError ||
            (tempValue.categoryId && !categoryKnown && !optionsLoading
              ? '現在の候補にないカテゴリです。選び直してください。'
              : undefined)
          }
        />
      </div>
    </form>
  )
}
