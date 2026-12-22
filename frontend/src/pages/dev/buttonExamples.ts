import type { AppButtonProps } from '../../components/CustomButton'

type Example = Pick<AppButtonProps, 'label' | 'variant' | 'size' | 'textStyle'> & { id: string; name: string }
export const buttonExamples: Example[] = [
  { id: '10483:16395', name: '11 登録', label: '登録する', variant: 'black' },
  { id: '10483:16396', name: '12 更新', label: '更新する', variant: 'black' },
  { id: '10483:16397', name: '13 取り消す', label: '取り消す', variant: 'black' },
  { id: '10483:16398', name: '14 閉じる', label: '閉じる', variant: 'outline', size: 'close' },
  { id: '10483:16399', name: '15 キャンセル', label: 'キャンセル', variant: 'outline' },
  { id: '10483:16400', name: '16 戻る', label: '戻る', variant: 'outline', textStyle: 'latinSemibold' },
  { id: '10483:16436', name: '17 変更取り消し', label: '変更を取り消す', variant: 'outline', textStyle: 'latinSemibold' },
  { id: '10483:16813', name: '18 ブックマーク登録', label: 'ブックマークに登録', variant: 'studentPrimary', size: 'compact' },
  { id: '10483:16816', name: '18 ブックマーク削除', label: 'ブックマークから削除', variant: 'secondary', size: 'compact' },
  { id: '10483:16819', name: '19 QR表示', label: 'QRコードを表示', variant: 'studentPrimary', size: 'compact' },
  { id: '10483:16829', name: '20 マイQR表示', label: 'マイQRコードを表示', variant: 'studentPrimary' },
  { id: '10483:16401', name: '21 情報更新', label: '情報を更新する', variant: 'studentPrimary' },
  { id: '10483:16402', name: '22 捜索終了', label: '捜索を終了する', variant: 'secondary' },
  { id: '10483:16403', name: '23 捜索再開', label: '捜索を再開する', variant: 'studentPrimary' },
  { id: '10483:16404', name: '24 候補除外', label: '除外する', variant: 'secondary' },
  { id: '10483:16405', name: '31 返却手続き', label: '返却手続きへ', variant: 'adminPrimary' },
  { id: '10483:16406', name: '32 次へ', label: '次へ', variant: 'adminPrimary' },
  { id: '10483:16407', name: '33 返却完了', label: '返却を完了する', variant: 'adminPrimary' },
  { id: '10483:16408', name: '34 処分', label: '処分する', variant: 'dark' },
  { id: '10483:16409', name: '35 情報更新', label: '情報を更新する', variant: 'outline' },
  { id: '10523:2540', name: '36 削除', label: '削除する', variant: 'adminPrimary' },
]
