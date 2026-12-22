import { useEffect, useRef, useState } from 'react'
import type { PhotoSuggestions, suggestFromPhoto } from '../../api/photoSuggestions'
import type { FoundItemDraft } from './foundItemRegisterModel'

type Analysis = { file: File; suggestions?: PhotoSuggestions; message: string; error?: boolean; running?: boolean }

export function usePhotoSuggestions(file: File | undefined, analyze: typeof suggestFromPhoto | undefined,
  draft: FoundItemDraft, revision: number) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [edits, setEdits] = useState<{ revision: number; category?: boolean; subcategory?: boolean; colors?: boolean }>({ revision })
  const [source, setSource] = useState(file)
  if (source !== file) {
    setSource(file)
    setAnalysis(null)
  }
  if (edits.revision !== revision) setEdits({ revision })
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => {
    pending.current?.abort()
    pending.current = null
  }, [file, analyze, revision])

  async function start() {
    if (!file || !analyze || pending.current) return

    const controller = new AbortController()
    pending.current = controller
    setAnalysis({ file, running: true, message: '' })
    try {
      const suggestions = await analyze(file, controller.signal)
      if (controller.signal.aborted) return
      const hasSuggestions = Boolean(suggestions.categoryId || suggestions.colorIds.length)
      setAnalysis({
        file, suggestions, error: !hasSuggestions,
        message: hasSuggestions ? '写真の解析が終わりました。登録内容をご確認ください。' : '写真から判別できませんでした。手入力してください。',
      })
    } catch {
      if (!controller.signal.aborted) setAnalysis({ file, error: true, message: '写真を解析できませんでした。手入力で登録できます。' })
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }
  const result = analysis?.file === file ? analysis : null
  const suggestion = result?.suggestions
  const manual = edits.revision === revision ? edits : { revision }
  const value = { ...draft }
  if (suggestion && !manual.category && !draft.categoryId && suggestion.categoryId) {
    value.categoryId = String(suggestion.categoryId)
  }
  if (suggestion?.subcategoryId && String(suggestion.categoryId) === value.categoryId && !manual.subcategory && !draft.subcategoryIds.length) {
    value.subcategoryIds = [String(suggestion.subcategoryId)]
  }
  if (suggestion && !manual.colors && !draft.colorIds.length) value.colorIds = suggestion.colorIds.map(String)

  function remember(fields: Partial<Omit<typeof edits, 'revision'>>) {
    setEdits(previous => ({ ...(previous.revision === revision ? previous : {}), revision, ...fields }))
  }
  return {
    value, remember, start,
    analyzing: result?.running ?? false,
    message: result?.message ?? '',
    error: result?.error ?? false,
    finishReview() {
      if (pending.current && file && result?.running) {
        pending.current.abort()
        pending.current = null
        setAnalysis({ file, message: '入力済みの内容で登録を続けます。' })
      }
    },
  }
}
