// Plano de la sala (renderer-free: lo usan la escena y scripts/check-layout.ts).
//
// Cada fila es una cuadrícula de 10 columnas. Fila A = la más cercana a la pantalla.
//   S = butaca disponible   X = butaca bloqueada (consume número)
//   _ = sin butaca (consume número)   . = pasillo (no consume número)

export type SeatStatus = 'available' | 'occupied' | 'blocked'

export interface Seat {
  id: string
  row: string
  rowIndex: number
  number: number
  col: number
  status: SeatStatus
  /** Centro de la butaca a nivel del piso de su fila. */
  x: number
  y: number
  z: number
  /** Rotación en Y para que la butaca mire al punto focal de la pantalla. */
  rotationY: number
  /** Posición en el plano 2D (cuadrícula recta, sin curvatura ni gradas). */
  flatX: number
  flatZ: number
}

export const ROWS: Record<string, string> = {
  A: '__.SSSS.XX',
  B: 'SS.SSSS.SS',
  C: 'SS.SSSS.SS',
  D: 'SS.SSSS.SS',
  E: 'SS.SSSS.SS',
  F: 'SS.SSSS.SS',
  G: 'SS.SSSS.SS',
  H: 'SS.SSSS.SS',
  I: 'SS.SSSS.SS',
  J: 'SSSSSSSSSS',
}

/** Ocupación simulada (la sala de ejemplo viene toda libre). */
export const OCCUPIED = new Set([
  'B5', 'B6', 'C1', 'D4', 'D5', 'E7', 'E8', 'F3', 'G4', 'G5', 'G6', 'H1', 'H2', 'I5', 'J4', 'J5', 'J6', 'J7',
])

/** Precio por butaca en pesos colombianos. */
export const PRICE = 12000

// ---- Geometría de la sala (metros) ----
export const COLS = 10
export const SEAT_SPACING = 0.62
export const ROW_DEPTH = 1.05
export const ROW_RISE = 0.32
export const FIRST_ROW_Z = 4.6
/** Las filas son arcos centrados en este punto (curvatura suave hacia la pantalla). */
export const ARC_CENTER_Z = -6

export const SCREEN = { width: 8.4, height: 3.6, bottom: 1.1, z: 0 }
export const SCREEN_CENTER = { x: 0, y: SCREEN.bottom + SCREEN.height / 2, z: SCREEN.z }

export const rowLetters = Object.keys(ROWS)
export const rowRadius = (rowIndex: number) => FIRST_ROW_Z + rowIndex * ROW_DEPTH - ARC_CENTER_Z
export const rowFloorY = (rowIndex: number) => rowIndex * ROW_RISE

/** Posición sobre el arco de una fila a partir de la x "plana". */
export function arcPoint(rowIndex: number, flatX: number) {
  const r = rowRadius(rowIndex)
  const a = flatX / r
  return { x: Math.sin(a) * r, z: ARC_CENTER_Z + Math.cos(a) * r, angle: a }
}

export const colX = (col: number) => (col - (COLS - 1) / 2) * SEAT_SPACING

function buildSeats(): Seat[] {
  const seats: Seat[] = []
  rowLetters.forEach((row, rowIndex) => {
    let number = 0
    ;[...ROWS[row]].forEach((ch, col) => {
      if (ch === '.') return
      number++
      if (ch === '_') return
      const id = `${row}${number}`
      const p = arcPoint(rowIndex, colX(col))
      // La geometría local mira a -Z; la rotamos hacia el centro del arco.
      const fx = -p.x
      const fz = ARC_CENTER_Z - p.z
      seats.push({
        id,
        row,
        rowIndex,
        number,
        col,
        status: ch === 'X' ? 'blocked' : OCCUPIED.has(id) ? 'occupied' : 'available',
        x: p.x,
        y: rowFloorY(rowIndex),
        z: p.z,
        rotationY: Math.atan2(-fx, -fz),
        flatX: colX(col),
        flatZ: FIRST_ROW_Z + rowIndex * ROW_DEPTH,
      })
    })
  })
  return seats
}

export const SEATS = buildSeats()
export const SEAT_BY_ID = new Map(SEATS.map((s) => [s.id, s]))

/** Posición de los ojos de alguien sentado en la butaca. */
export function eyePosition(seat: Seat) {
  const back = 0.08
  return {
    x: seat.x + Math.sin(seat.rotationY) * back,
    y: seat.y + 1.15,
    z: seat.z + Math.cos(seat.rotationY) * back,
  }
}
