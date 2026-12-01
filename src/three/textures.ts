import { CanvasTexture, SRGBColorSpace } from 'three'

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function toTexture(c: HTMLCanvasElement) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif'

/** Texto blanco (se tiñe con material.color). */
export function textTexture(text: string, w = 128, h = 64) {
  const [c, g] = canvas(w, h)
  g.fillStyle = '#ffffff'
  g.font = `700 ${Math.round(h * 0.62)}px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, w / 2, h / 2 + 2)
  return toTexture(c)
}

/** Barra "PANTALLA" del plano 2D. */
export function screenBarTexture() {
  const [c, g] = canvas(1024, 96)
  const grd = g.createLinearGradient(0, 0, 0, 96)
  grd.addColorStop(0, '#59606f')
  grd.addColorStop(1, '#3a404c')
  g.fillStyle = grd
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(1024, 0)
  g.lineTo(1024, 58)
  g.lineTo(930, 96)
  g.lineTo(94, 96)
  g.lineTo(0, 58)
  g.closePath()
  g.fill()
  g.fillStyle = '#d5dae4'
  g.font = `700 44px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  ;(g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '22px'
  g.fillText('PANTALLA', 523, 44)
  return toTexture(c)
}

export function glowTexture(rgb = '110,155,255', alpha = 1) {
  const [c, g] = canvas(128, 128)
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, `rgba(${rgb},${alpha})`)
  grd.addColorStop(0.35, `rgba(${rgb},${alpha * 0.4})`)
  grd.addColorStop(0.7, `rgba(${rgb},${alpha * 0.08})`)
  grd.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  return toTexture(c)
}

export function crossTexture() {
  const [c, g] = canvas(128, 128)
  g.strokeStyle = 'rgba(150,160,180,0.75)'
  g.lineWidth = 8
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(34, 34)
  g.lineTo(94, 94)
  g.moveTo(94, 34)
  g.lineTo(34, 94)
  g.stroke()
  return toTexture(c)
}
