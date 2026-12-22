// API-05 exposes color names, not RGB values. Keep presentation colors in one place.
const colors: Record<string, string> = {
  黒: '#000000', 白: '#ffffff', 灰色: '#808080', 赤: '#d32f2f', 青: '#1565c0',
  水色: '#81d4fa', 緑: '#2e7d32', 黄色: '#ffeb3b', 黄: '#ffeb3b',
  オレンジ: '#ff9800', ピンク: '#f48fb1', 紫: '#8e24aa', 茶色: '#795548',
  ベージュ: '#e5d3b3', 金色: '#d4af37', 銀色: '#c0c0c0',
}
export function ColorSwatch({ name }: { name: string }) {
  return <span aria-hidden="true" className="lf-color-swatch" data-color-name={name}
    style={{ background: colors[name] ?? (name === '透明' ? 'transparent' : 'repeating-linear-gradient(45deg,#ddd 0 3px,#fff 3px 6px)') }} />
}
