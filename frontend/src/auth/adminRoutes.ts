export const ADMIN_SCREENS = [
  { path: 'register', id: 'A-01', title: '拾得物新規登録' },
  { path: 'search', id: 'A-02', title: '拾得物検索・一覧' },
  { path: 'manage', id: 'A-03', title: '拾得物情報管理' },
  { path: 'return', id: 'A-04', title: '拾得物返却手続き' },
  { path: 'dispose', id: 'A-05', title: '拾得物処分' },
  { path: 'student-view', id: 'A-06', title: '学生画面閲覧' },
]
export type AdminScreen = typeof ADMIN_SCREENS[number]
