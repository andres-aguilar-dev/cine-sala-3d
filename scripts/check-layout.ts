// Verificación sin renderer: plano, orientación de butacas y picking.
import { InstancedMesh, Matrix4, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { ROWS, SCREEN_CENTER, SEATS, eyePosition } from '../src/data/layout.ts'
import { createSeatGeometry, seatMatrix, seatPose } from '../src/three/seatGeometry.ts'

let failures = 0
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failures++
    console.error('✗', msg)
  }
}

// 1. Plano
const selectable = SEATS.filter((s) => s.status !== 'blocked')
const blocked = SEATS.filter((s) => s.status === 'blocked')
check(selectable.length === 78, `78 butacas seleccionables (hay ${selectable.length})`)
check(blocked.map((s) => s.id).join() === 'A7,A8', `bloqueadas A7,A8 (hay ${blocked.map((s) => s.id)})`)
check(SEATS.filter((s) => s.row === 'A').map((s) => s.id).join() === 'A3,A4,A5,A6,A7,A8', 'fila A = A3..A8')
check(SEATS.filter((s) => s.row === 'J').length === 10, 'fila J con 10 butacas')
for (const r of 'BCDEFGHI') check(SEATS.filter((s) => s.row === r).length === 8, `fila ${r} con 8 butacas`)
check(new Set(SEATS.map((s) => s.id)).size === SEATS.length, 'ids únicos')
check(Object.keys(ROWS)[0] === 'A', 'fila A primero (junto a la pantalla)')
// Fila A más cerca de la pantalla que la J, y J más alta.
const zA = SEATS.find((s) => s.id === 'A4')!, zJ = SEATS.find((s) => s.id === 'J5')!
check(zA.z < zJ.z && zA.y < zJ.y, 'filas escalonadas alejándose de la pantalla')

// 2. Orientación: el frente local (-Z) debe apuntar hacia la pantalla.
const screen = new Vector3(SCREEN_CENTER.x, SCREEN_CENTER.y, SCREEN_CENTER.z)
for (const s of SEATS) {
  const fwd = new Vector3(0, 0, -1).applyMatrix4(new Matrix4().extractRotation(seatMatrix(s)))
  const toScreen = screen.clone().sub(new Vector3(s.x, 0, s.z)).setY(0).normalize()
  check(fwd.dot(toScreen) > 0.95, `${s.id} mira a la pantalla (dot=${fwd.dot(toScreen).toFixed(3)})`)
  const e = eyePosition(s)
  check(e.z > s.z, `${s.id} ojos detrás del centro de la butaca`)
}

// 3. Picking: un rayo vertical y uno desde la cámara aérea sobre cada butaca devuelven esa butaca.
const mesh = new InstancedMesh(createSeatGeometry(), new MeshBasicMaterial(), SEATS.length)
mesh.updateMatrixWorld()
const ray = new Raycaster()

// 3a. Plano 2D (morph = 0): cuadrícula recta, rayo cenital.
SEATS.forEach((s, i) => mesh.setMatrixAt(i, seatMatrix(s, 0)))
mesh.computeBoundingSphere()
SEATS.forEach((s, i) => {
  const p = seatPose(s, 0)
  check(p.y === 0 && p.rotationY === 0, `${s.id} plano en el piso y recto`)
  ray.set(new Vector3(p.x, 100, p.z - 0.05), new Vector3(0, -1, 0))
  const hit = ray.intersectObject(mesh)[0]?.instanceId
  check(hit === i, `${s.id} picking en plano 2D (got ${hit === undefined ? '-' : SEATS[hit].id})`)
})
// Plano: butacas de la misma fila alineadas y sin solaparse.
for (const r of Object.keys(ROWS)) {
  const row = SEATS.filter((s) => s.row === r)
  check(new Set(row.map((s) => s.flatZ)).size === 1, `fila ${r} recta en el plano`)
}

// 3b. Sala 3D (morph = 1).
SEATS.forEach((s, i) => mesh.setMatrixAt(i, seatMatrix(s)))
mesh.computeBoundingSphere()
const overviewCam = new Vector3(0, 18, 16)
SEATS.forEach((s, i) => {
  const cushion = new Vector3(s.x, s.y + 0.45, s.z - 0.05)
  ray.set(cushion.clone().add(new Vector3(0, 5, 0)), new Vector3(0, -1, 0))
  const down = ray.intersectObject(mesh)[0]?.instanceId
  check(down === i, `${s.id} picking vertical (got ${down === undefined ? '-' : SEATS[down].id})`)
  ray.set(overviewCam, cushion.clone().sub(overviewCam).normalize())
  const cam = ray.intersectObject(mesh)[0]?.instanceId
  check(cam === i, `${s.id} picking desde cámara aérea (got ${cam === undefined ? '-' : SEATS[cam].id})`)
})

console.log(failures ? `\n${failures} fallos` : `OK: ${SEATS.length} butacas, orientación y picking verificados`)
process.exit(failures ? 1 : 0)
