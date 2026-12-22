import { HeaderFrame } from './AppHeader'
import type { AppHeaderProps } from './AppHeader'
import studentLogo from './assets/findly-student.png'
import { studentMenuItems } from './headerMenus'

export type StudentHeaderProps = AppHeaderProps
export function StudentHeader({ items = studentMenuItems, homeTo = '/student/items',
  brand = <img className="lf-student-logo" src={studentLogo} alt="Findly" />, ...props }: StudentHeaderProps) {
  return <HeaderFrame {...props} theme="student" items={items} homeTo={homeTo} brand={brand} />
}
