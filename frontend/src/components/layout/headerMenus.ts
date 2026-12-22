import type { NavigationItem } from './Navigation'

// Pending student screens currently provide navigation placeholders.
export const studentMenuItems: readonly NavigationItem[] = [
  { id: 'items', label: '届いた落とし物を探す', to: '/student/items' },
  { id: 'lost', label: 'なくした物の管理', to: '/student/lost-items' },
  { id: 'bookmarks', label: 'ブックマーク閲覧', to: '/student/bookmarks' },
  { id: 'guide', label: '落とし物の受け取り方', to: '/student/guide' },
]
export const adminMenuItems: readonly NavigationItem[] = [
  { id: 'register', label: '拾得物登録', to: '/admin/register' },
  { id: 'search', label: '拾得物検索', to: '/admin/search', matchPaths: ['/admin/search', '/admin/manage', '/admin/return'] },
  { id: 'dispose', label: '拾得物処分', to: '/admin/dispose' },
  { id: 'student-view', label: '学生画面閲覧', to: '/admin/student-view' },
]
