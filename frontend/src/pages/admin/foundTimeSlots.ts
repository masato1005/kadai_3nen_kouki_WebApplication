/** A-01 display labels only. API-24 continues to receive the starting hour/null. */
export function foundTimeSlotLabel(hour: number): string {
  return hour === 23 ? '23時〜翌0時' : `${hour}時〜${hour + 1}時`
}
export const foundTimeSlotOptions = [
  { value: '', label: '未選択' },
  ...Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: foundTimeSlotLabel(hour) })),
]

/** Capture once at form opening/clear; independent of the device's configured time zone. */
export function currentTokyoHour(now: Date = new Date()): string {
  return String(Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tokyo', hour: '2-digit', hourCycle: 'h23',
  }).format(now)))
}

/** API-24's calendar date, without converting a UTC ISO string into a local date. */
export function currentTokyoDate(now: Date = new Date()): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}
