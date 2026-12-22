import { HeaderFrame } from './AppHeader'
import type { AppHeaderProps } from './AppHeader'
import { adminMenuItems } from './headerMenus'

export type AdminHeaderProps = AppHeaderProps
export function AdminHeader({ items = adminMenuItems, homeTo = '/admin/register', ...props }: AdminHeaderProps) {
  return <HeaderFrame {...props} theme="admin" items={items} homeTo={homeTo} />
}
