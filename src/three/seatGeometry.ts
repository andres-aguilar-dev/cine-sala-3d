import { BoxGeometry, BufferAttribute, type BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Seat } from '../data/layout.ts'

/** Tiñe una geometría con un color de vértice (se multiplica con el color de instancia). */
function tint(g: BufferGeometry, shade: number) {
  const count = g.getAttribute('position').count
  const colors = new Float32Array(count * 3).fill(shade)
  g.setAttribute('color', new BufferAttribute(colors, 3))
  return g
}

function place(g: BufferGeometry, x: number, y: number, z: number, rx = 0) {
  if (rx) g.rotateX(rx)
  g.translate(x, y, z)
  return g
}

/**
 * Butaca procedural. Origen = piso, centro de la butaca. Frente = -Z.
 * Todas las partes se fusionan en una sola geometría para usar un InstancedMesh.
 */
export function createSeatGeometry(): BufferGeometry {
  const parts = [
    // pedestal
    tint(place(new BoxGeometry(0.28, 0.34, 0.3), 0, 0.17, 0.02), 0.25),
    // cojín
    tint(place(new RoundedBoxGeometry(0.5, 0.13, 0.46, 3, 0.05), 0, 0.42, -0.03), 1),
    // respaldo
    tint(place(new RoundedBoxGeometry(0.52, 0.64, 0.12, 3, 0.05), 0, 0.8, 0.22, 0.14), 1),
    // apoyabrazos
    tint(place(new RoundedBoxGeometry(0.06, 0.06, 0.46, 2, 0.025), -0.28, 0.62, 0.0), 0.45),
    tint(place(new RoundedBoxGeometry(0.06, 0.06, 0.46, 2, 0.025), 0.28, 0.62, 0.0), 0.45),
    tint(place(new BoxGeometry(0.05, 0.6, 0.1), -0.28, 0.3, 0.06), 0.3),
    tint(place(new BoxGeometry(0.05, 0.6, 0.1), 0.28, 0.3, 0.06), 0.3),
  ].map((g) => (g.index ? g.toNonIndexed() : g))
  const merged = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

const _q = new Quaternion()
const _s = new Vector3(1, 1, 1)
const _e = new Euler()

/**
 * Posición de la butaca según el "morph" entre el plano 2D (m = 0: cuadrícula recta en el piso)
 * y la sala 3D (m = 1: filas curvas sobre gradas, mirando a la pantalla).
 */
export function seatPose(seat: Seat, m = 1) {
  return {
    x: seat.flatX + (seat.x - seat.flatX) * m,
    y: seat.y * m,
    z: seat.flatZ + (seat.z - seat.flatZ) * m,
    rotationY: seat.rotationY * m,
  }
}

export function seatMatrix(seat: Seat, m = 1, out = new Matrix4()) {
  const p = seatPose(seat, m)
  _q.setFromEuler(_e.set(0, p.rotationY, 0))
  return out.compose(new Vector3(p.x, p.y, p.z), _q, _s)
}
