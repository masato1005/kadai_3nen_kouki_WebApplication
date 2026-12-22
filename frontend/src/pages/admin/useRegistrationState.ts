import { suggestFromPhoto } from '../../api/photoSuggestions'
import { usePhotoSuggestions } from './usePhotoSuggestions'
import { useCallback, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { getItemOptions } from '../../api/itemOptions'
import type { ItemOptions } from '../../api/itemOptions'
import { adminErrorMessage } from '../../api/adminAuth'
import { emptyFoundItemDraft } from './foundItemRegisterModel'
import type { FoundItemDraft, RegistrationErrors } from './foundItemRegisterModel'
import { currentTokyoDate, currentTokyoHour } from './foundTimeSlots'
import type { UploadImage } from '../../components/admin/ImageUpload'
import type { FoundItemCreated } from '../../api/foundItemRegister'

/** In-memory draft lives above RequireAdmin while checking; cleared on route/logout/lock. */
export function useRegistrationState(initialDraft?: FoundItemDraft, analyzePhoto = suggestFromPhoto) {
  const [value, setDraftValue] = useState(() => initialDraft
    ? { ...initialDraft, subcategoryIds: [...initialDraft.subcategoryIds], colorIds: [...initialDraft.colorIds] }
    : emptyFoundItemDraft())
  const [images, setImages] = useState<UploadImage[]>([])
  const timeInitialized = useRef(initialDraft !== undefined)
  // The shared date/hour initialization guard also preserves restored or explicitly cleared values.
  const setValue: Dispatch<SetStateAction<FoundItemDraft>> = useCallback(next => {
    timeInitialized.current = true; setDraftValue(next)
  }, [])
  const initializeTime = useCallback(() => {
    if (timeInitialized.current) return
    timeInitialized.current = true
    const now = new Date()
    setDraftValue(current => ({ ...current, foundDay: currentTokyoDate(now), foundTimeSlot: currentTokyoHour(now) }))
  }, [])
  const [errors, setErrors] = useState<RegistrationErrors>({}), [confirm, setConfirm] = useState(false), [info, setInfo] = useState(false)
  const [clearConfirm, setClearConfirm] = useState(false)
  const [pending, setPending] = useState(false), [submissionError, setSubmissionError] = useState(''), [created, setCreated] = useState<FoundItemCreated | null>(null)
  const inFlight = useRef(false), generation = useRef(0)
  const [revision, setRevision] = useState(0)
  const [options, setOptions] = useState<{ data: ItemOptions | null; loading: boolean; error?: string }>({ data: null, loading: true })
  const optionsCache = useRef<ItemOptions | null>(null), optionsRequest = useRef<Promise<void> | null>(null), optionsEpoch = useRef(0), optionsFailed = useRef(false)
  const loadOptions = useCallback((retry = false): Promise<void> => {
    if (optionsRequest.current) return optionsRequest.current
    if (!retry && (optionsCache.current || optionsFailed.current)) return Promise.resolve()
    const epoch = optionsEpoch.current
    setOptions(current => ({ ...current, loading: true, error: undefined }))
    const request = getItemOptions().then(data => {
      if (epoch !== optionsEpoch.current) return
      optionsCache.current = data; optionsFailed.current = false; setOptions({ data, loading: false })
    }).catch(error => {
      if (epoch !== optionsEpoch.current) return
      optionsFailed.current = true; setOptions({ data: optionsCache.current, loading: false, error: adminErrorMessage(error) }); throw error
    }).finally(() => { if (optionsRequest.current === request) optionsRequest.current = null })
    optionsRequest.current = request
    return request
  }, [])
  function reset(clearOptions = false) {
    if (clearOptions) {
      optionsEpoch.current++; optionsCache.current = null; optionsRequest.current = null; optionsFailed.current = false
      setOptions({ data: null, loading: true })
    }
    generation.current++; inFlight.current = false; setRevision(value => value + 1)
    timeInitialized.current = false
    setDraftValue(emptyFoundItemDraft()); setImages([]); setErrors({}); setConfirm(false); setClearConfirm(false); setInfo(false); setPending(false); setSubmissionError(''); setCreated(null)
  }
  function resetToUnselected() {
  reset()
  const now = new Date()
  timeInitialized.current = true
  setDraftValue(current => ({
    ...current,
    foundDay: currentTokyoDate(now),
    foundTimeSlot: currentTokyoHour(now),
   }))
  }
  function begin() {
    if (inFlight.current) return null
    inFlight.current = true; setPending(true)
    return generation.current
  }
  function finish(current: number) {
    if (current === generation.current) { inFlight.current = false; setPending(false) }
  }
  const photo = usePhotoSuggestions(images[0]?.file, analyzePhoto, value, revision)
  return { photo, value, setValue, images, setImages, errors, setErrors, confirm, setConfirm, info, setInfo, pending, setPending,
    submissionError, setSubmissionError, created, setCreated, clearConfirm, setClearConfirm, inFlight, generation, revision, reset, resetToUnselected, initializeTime, begin, finish, options, loadOptions }
}
export type RegistrationState = ReturnType<typeof useRegistrationState>
