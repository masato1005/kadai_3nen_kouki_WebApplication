export const ADMIN_IDLE_MINUTES = 10
export const ADMIN_IDLE_MS = ADMIN_IDLE_MINUTES * 60 * 1000
export const ADMIN_ACTIVITY_KEY = 'lostfound.admin.activity.v1'
export type AdminActivity = { lastActivity: number; locked: boolean; pendingLogout: boolean }

export function pinError(pin: string): string {
  if (!pin) return 'PINを入力してください。'
  if (!/^[0-9]+$/.test(pin)) return 'PINは半角数字で入力してください。'
  if (pin.length !== 6) return 'PINは6桁で入力してください。'
  return ''
}

// 保存するのは操作時刻と終了待ちの印だけ。PIN・Cookie・CSRF・認証済みフラグは保存しない。
export function readAdminActivity(storage: Pick<Storage, 'getItem'>, now = Date.now()): AdminActivity | null {
  try {
    const value = JSON.parse(storage.getItem(ADMIN_ACTIVITY_KEY) ?? 'null')
    if (!value || !Number.isFinite(value.lastActivity) || value.lastActivity <= 0 || value.lastActivity > now
      || typeof value.locked !== 'boolean' || typeof value.pendingLogout !== 'boolean') return null
    return { lastActivity: value.lastActivity, locked: value.locked, pendingLogout: value.pendingLogout }
  } catch { return null }
}

export function adminActivityExpired(activity: AdminActivity, now = Date.now()): boolean {
  return activity.locked || activity.lastActivity > now || now - activity.lastActivity >= ADMIN_IDLE_MS
}
