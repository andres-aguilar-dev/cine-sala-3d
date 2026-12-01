import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  MOUSE,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Raycaster,
  Scene,
  ShaderMaterial,
  Shape,
  Sprite,
  SpriteMaterial,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  ARC_CENTER_Z,
  COLS,
  FIRST_ROW_Z,
  ROW_DEPTH,
  SCREEN,
  SCREEN_CENTER,
  SEATS,
  SEAT_BY_ID,
  colX,
  eyePosition,
  rowFloorY,
  rowLetters,
  rowRadius,
} from '../data/layout.ts'
import { createSeatGeometry, seatMatrix, seatPose } from './seatGeometry.ts'
import { crossTexture, glowTexture, screenBarTexture, textTexture } from './textures.ts'
import { screenFragment, screenVertex } from './screenShader.ts'

/** plan = plano 2D (cenital, casi ortográfico). seat = vista 3D desde una butaca. */
export type ViewMode = 'plan' | 'seat'

export interface SceneCallbacks {
  onSeatTap: (id: string) => void
  onHover: (id: string | null, clientX: number, clientY: number) => void
  /** La cámara terminó de llegar a la vista pedida. */
  onSettled: (mode: ViewMode) => void
  /** El usuario movió la cámara en la vista 3D. */
  onLook: () => void
}

const SEAT_COLORS = {
  available: new Color('#f1f3f8'),
  hover: new Color('#b9cbff'),
  occupied: new Color('#4b505b'),
  blocked: new Color('#15181f'),
  selected: new Color('#3d6cf0'),
}
const LABEL_COLORS = {
  available: new Color('#1b2333'),
  occupied: new Color('#9aa0ac'),
  selected: new Color('#ffffff'),
}

const ROOM_HALF_WIDTH = 4.7
const ROOM_HEIGHT = 7.5
const LAST_ROW = rowLetters.length - 1
const BACK_WALL_Z = ARC_CENTER_Z + rowRadius(LAST_ROW) + ROW_DEPTH / 2 + 1.3
const PLAN_FOV = 8
/** Solo en desarrollo: ?slow=10 ralentiza las transiciones para inspeccionarlas. */
const TIME_SCALE = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('slow')) || 1 : 1
const SCREEN_BAR_Z = FIRST_ROW_Z - 1.7

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const smooth = (a: number, b: number, x: number) => {
  const t = MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const bezier = (a: Vector3, b: Vector3, c: Vector3, t: number, out: Vector3) => {
  const u = 1 - t
  return out
    .copy(a)
    .multiplyScalar(u * u)
    .addScaledVector(b, 2 * u * t)
    .addScaledVector(c, t * t)
}

interface Pose {
  pos: Vector3
  target: Vector3
  fov: number
}

/**
 * Transición de cámara por una curva de Bézier (p0 -> p1 -> p2).
 * El FOV se deriva del "tamaño de encuadre" (dist · tan(fov/2)) para que el paso de la vista
 * casi ortográfica del plano a la perspectiva de la butaca sea continuo (efecto dolly-zoom).
 */
interface Tween {
  p: [Vector3, Vector3, Vector3]
  t: [Vector3, Vector3, Vector3]
  s0: number
  s2: number
  m0: number
  m1: number
  start: number
  duration: number
  done?: () => void
}

/** Polígono (en el plano XZ) de la franja entre dos arcos, recortado a |x| <= halfWidth. */
function arcBandShape(rInner: number, rOuter: number, halfWidth: number, segments = 48) {
  const shape = new Shape()
  // Shape (sx, sy) -> mundo (x = sx, z = -sy) tras rotateX(-PI/2)
  const pt = (r: number, x: number) => {
    const xx = Math.min(Math.abs(x), r) * Math.sign(x)
    return new Vector2(xx, -(ARC_CENTER_Z + Math.sqrt(r * r - xx * xx)))
  }
  for (let i = 0; i <= segments; i++) {
    const p = pt(rOuter, -halfWidth + (2 * halfWidth * i) / segments)
    i === 0 ? shape.moveTo(p.x, p.y) : shape.lineTo(p.x, p.y)
  }
  for (let i = segments; i >= 0; i--) {
    const p = pt(rInner, -halfWidth + (2 * halfWidth * i) / segments)
    shape.lineTo(p.x, p.y)
  }
  return shape
}

export class TheaterScene {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera: PerspectiveCamera
  private controls: OrbitControls
  private seatsMesh!: InstancedMesh
  private screenMat!: ShaderMaterial
  private screenLight!: PointLight
  private beam!: Mesh
  /** Todo lo que "se levanta" al pasar a 3D: gradas, paredes, pantalla. */
  private room = new Group()
  private screenBar!: Mesh
  private seatLabels: Sprite[] = []
  private glows = new Map<number, Sprite>()
  private glowTex = glowTexture('90,135,255', 0.55)
  private raycaster = new Raycaster()
  private pointer = new Vector2()
  private selected = new Set<string>()
  private hoveredIndex = -1
  private mode: ViewMode = 'plan'
  private activeSeat: string | null = null
  private morph = 0
  private tween: Tween | null = null
  private dragging = false
  private down: { x: number; y: number; t: number } | null = null
  private ro: ResizeObserver
  private tmp = new Vector3()

  constructor(
    private container: HTMLElement,
    private cb: SceneCallbacks,
  ) {
    const { clientWidth: w, clientHeight: h } = container

    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h)
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.15
    const canvas = this.renderer.domElement
    canvas.style.touchAction = 'none'
    canvas.style.display = 'block'
    container.appendChild(canvas)

    this.scene.background = new Color('#05070c')
    this.camera = new PerspectiveCamera(PLAN_FOV, w / h, 0.5, 600)

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.1
    this.controls.screenSpacePanning = true
    this.controls.addEventListener('change', this.clampTarget)
    // Detecta cuando el usuario mira alrededor en 3D (arrastre real, no la cámara animada).
    this.controls.addEventListener('start', () => (this.dragging = true))
    this.controls.addEventListener('end', () => (this.dragging = false))
    this.controls.addEventListener('change', () => {
      if (this.dragging && this.mode === 'seat' && !this.tween) this.cb.onLook()
    })

    this.buildLights()
    this.buildRoom()
    this.buildScreen()
    this.buildSeats()
    this.scene.add(this.room)

    const plan = this.planPose()
    this.applyPose(plan)
    this.applyMorph(0)
    this.planControls(plan)

    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointerup', this.onPointerUp)
    canvas.addEventListener('pointermove', this.onPointerMove)
    canvas.addEventListener('pointerleave', this.onPointerLeave)

    this.ro = new ResizeObserver(this.onResize)
    this.ro.observe(container)

    this.renderer.setAnimationLoop(this.frame)
  }

  // ---------------------------------------------------------------- build

  private buildLights() {
    this.scene.add(new HemisphereLight('#7f92d6', '#07080c', 1.1))
    const key = new DirectionalLight('#dfe6ff', 1.6)
    key.position.set(3, 14, 12)
    this.scene.add(key)
    this.screenLight = new PointLight('#ffb48a', 30, 30, 1.4)
    this.screenLight.position.set(0, SCREEN_CENTER.y, 2.2)
    this.scene.add(this.screenLight)
  }

  private buildRoom() {
    const floorMat = new MeshStandardMaterial({ color: '#0c1019', roughness: 0.95 })
    const stepMat = new MeshStandardMaterial({ color: '#111725', roughness: 0.9 })
    const wallMat = new MeshStandardMaterial({ color: '#0b0e16', roughness: 1 })
    const panelMat = new MeshStandardMaterial({ color: '#141b2b', roughness: 0.85 })
    const sconceMat = new MeshBasicMaterial({ color: '#3657d8' })
    const ledMat = new MeshBasicMaterial({ color: '#ffb25e' })

    // El piso queda fuera del grupo "room": es la base del plano 2D.
    const depth = BACK_WALL_Z + 1
    const floor = new Mesh(new PlaneGeometry(ROOM_HALF_WIDTH * 2 + 1.2, depth + 1), floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0, depth / 2 - 1)
    this.scene.add(floor)

    // Barra "PANTALLA" del plano (se desvanece al pasar a 3D).
    this.screenBar = new Mesh(
      new PlaneGeometry(6.6, 0.62),
      new MeshBasicMaterial({ map: screenBarTexture(), transparent: true, depthWrite: false }),
    )
    this.screenBar.rotation.x = -Math.PI / 2
    this.screenBar.position.set(0, 0.01, SCREEN_BAR_Z)
    this.scene.add(this.screenBar)

    // Gradas curvas (fila B en adelante).
    for (let r = 1; r <= LAST_ROW; r++) {
      const inner = rowRadius(r) - ROW_DEPTH / 2
      const outer = r === LAST_ROW ? BACK_WALL_Z - ARC_CENTER_Z + 0.5 : rowRadius(r) + ROW_DEPTH / 2
      const geo = new ExtrudeGeometry(arcBandShape(inner, outer, ROOM_HALF_WIDTH), {
        depth: rowFloorY(r),
        bevelEnabled: false,
        curveSegments: 1,
      })
      geo.rotateX(-Math.PI / 2)
      this.room.add(new Mesh(geo, stepMat))
    }

    // Luces de pasillo (en la contrahuella de cada grada).
    const ledPositions: Matrix4[] = []
    for (let r = 1; r <= LAST_ROW - 1; r++) {
      for (const col of [2, 7]) {
        const R = rowRadius(r)
        const a = colX(col) / R
        const rf = R - ROW_DEPTH / 2 - 0.012
        ledPositions.push(
          new Matrix4().compose(
            new Vector3(Math.sin(a) * rf, rowFloorY(r) - 0.07, ARC_CENTER_Z + Math.cos(a) * rf),
            new Quaternion().setFromEuler(new Euler(0, a, 0)),
            new Vector3(1, 1, 1),
          ),
        )
      }
    }
    const leds = new InstancedMesh(new BoxGeometry(0.22, 0.035, 0.02), ledMat, ledPositions.length)
    ledPositions.forEach((m, i) => leds.setMatrixAt(i, m))
    this.room.add(leds)

    // Paredes.
    for (const side of [-1, 1]) {
      const wall = new Mesh(new BoxGeometry(0.6, ROOM_HEIGHT, depth + 1), wallMat)
      wall.position.set(side * (ROOM_HALF_WIDTH + 0.3), ROOM_HEIGHT / 2, depth / 2 - 1)
      this.room.add(wall)
      for (let z = 1.2; z < BACK_WALL_Z - 1; z += 2.3) {
        const panel = new Mesh(new BoxGeometry(0.08, 2.8, 1.7), panelMat)
        panel.position.set(side * (ROOM_HALF_WIDTH - 0.04), 3.6 + z * 0.08, z)
        this.room.add(panel)
        const sconce = new Mesh(new BoxGeometry(0.03, 0.7, 0.06), sconceMat)
        sconce.position.set(side * (ROOM_HALF_WIDTH - 0.02), 5.6 + z * 0.08, z + 1.15)
        this.room.add(sconce)
      }
    }
    const backWall = new Mesh(new BoxGeometry(ROOM_HALF_WIDTH * 2 + 1.2, ROOM_HEIGHT, 0.6), wallMat)
    backWall.position.set(0, ROOM_HEIGHT / 2, BACK_WALL_Z + 0.3)
    this.room.add(backWall)
    const frontWall = new Mesh(new BoxGeometry(ROOM_HALF_WIDTH * 2 + 1.2, ROOM_HEIGHT, 0.6), wallMat)
    frontWall.position.set(0, ROOM_HEIGHT / 2, SCREEN.z - 0.6)
    this.room.add(frontWall)

    const ceiling = new Mesh(new PlaneGeometry(ROOM_HALF_WIDTH * 2, depth), wallMat)
    ceiling.rotation.x = Math.PI / 2 // mira hacia abajo: invisible desde arriba
    ceiling.position.set(0, ROOM_HEIGHT, depth / 2 - 1)
    this.room.add(ceiling)

    const stage = new Mesh(new BoxGeometry(ROOM_HALF_WIDTH * 2, 0.45, 1.3), panelMat)
    stage.position.set(0, 0.225, SCREEN.z + 0.35)
    this.room.add(stage)

    // Cabina de proyección + haz de luz (solo en la vista desde la butaca).
    const projY = 5.9
    const booth = new Mesh(new PlaneGeometry(0.7, 0.4), new MeshBasicMaterial({ color: '#cfe0ff' }))
    booth.position.set(0, projY, BACK_WALL_Z - 0.01)
    booth.rotation.y = Math.PI
    this.room.add(booth)
    const from = new Vector3(0, projY, BACK_WALL_Z)
    const to = new Vector3(SCREEN_CENTER.x, SCREEN_CENTER.y, SCREEN_CENTER.z)
    const len = from.distanceTo(to)
    const beamGeo = new CylinderGeometry(0.1, SCREEN.height * 0.5, len, 48, 1, true)
    beamGeo.translate(0, -len / 2, 0)
    beamGeo.scale(SCREEN.width / SCREEN.height, 1, 1)
    this.beam = new Mesh(
      beamGeo,
      new MeshBasicMaterial({
        color: '#9fb6ff',
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    )
    this.beam.position.copy(from)
    this.beam.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), to.clone().sub(from).normalize())
    this.room.add(this.beam)
  }

  private buildScreen() {
    const frame = new Mesh(
      new BoxGeometry(SCREEN.width + 0.3, SCREEN.height + 0.3, 0.06),
      new MeshStandardMaterial({ color: '#020203', roughness: 1 }),
    )
    frame.position.set(0, SCREEN_CENTER.y, SCREEN.z - 0.05)
    this.room.add(frame)

    this.screenMat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: screenVertex,
      fragmentShader: screenFragment,
    })
    const screen = new Mesh(new PlaneGeometry(SCREEN.width, SCREEN.height), this.screenMat)
    screen.position.set(0, SCREEN_CENTER.y, SCREEN.z)
    this.room.add(screen)

    const halo = new Mesh(
      new PlaneGeometry(SCREEN.width * 1.6, SCREEN.height * 2.1),
      new MeshBasicMaterial({
        map: glowTexture('255,150,110', 0.35),
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    )
    halo.position.set(0, SCREEN_CENTER.y, SCREEN.z - 0.28)
    this.room.add(halo)
  }

  private buildSeats() {
    const geo = createSeatGeometry()
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 })
    const mesh = new InstancedMesh(geo, mat, SEATS.length)
    SEATS.forEach((seat, i) => mesh.setColorAt(i, SEAT_COLORS[seat.status]))
    this.seatsMesh = mesh
    this.scene.add(mesh)

    const cross = crossTexture()
    SEATS.forEach((seat) => {
      if (seat.status === 'blocked') {
        const sprite = new Sprite(new SpriteMaterial({ map: cross, transparent: true, depthWrite: false }))
        sprite.scale.setScalar(0.5)
        this.scene.add(sprite)
        this.seatLabels.push(sprite) // marcador de posición para mantener índices
        return
      }
      const label = new Sprite(
        new SpriteMaterial({ map: textTexture(seat.id), transparent: true, depthWrite: false }),
      )
      label.scale.set(0.48, 0.24, 1)
      label.renderOrder = 5
      this.seatLabels.push(label)
      this.scene.add(label)
    })
    this.refreshColors()
  }

  // ---------------------------------------------------------------- morph 2D <-> 3D

  /** m = 0 plano 2D, m = 1 sala 3D. */
  private applyMorph(m: number) {
    this.morph = m
    const mat = new Matrix4()
    SEATS.forEach((seat, i) => {
      this.seatsMesh.setMatrixAt(i, seatMatrix(seat, m, mat))
      const p = seatPose(seat, m)
      this.seatLabels[i].position.set(p.x, p.y + 1.25, p.z - 0.05)
      this.glows.get(i)?.position.set(p.x, p.y + 0.6, p.z)
    })
    this.seatsMesh.instanceMatrix.needsUpdate = true
    this.seatsMesh.computeBoundingSphere()

    // Etiquetas y marcas del plano se apagan en el primer tramo.
    const planAlpha = 1 - smooth(0, 0.35, m)
    for (const s of this.seatLabels) s.material.opacity = planAlpha
    for (const g of this.glows.values()) g.material.opacity = planAlpha
    ;(this.screenBar.material as MeshBasicMaterial).opacity = planAlpha
    this.screenBar.visible = planAlpha > 0.001

    // La sala se levanta desde el piso.
    const rise = smooth(0.1, 1, m)
    this.room.visible = rise > 0.02
    this.room.scale.y = Math.max(rise, 0.02)
    this.screenLight.intensity = 26 * rise
  }

  // ---------------------------------------------------------------- views

  getMode() {
    return this.mode
  }

  setSelection(ids: string[]) {
    this.selected = new Set(ids)
    this.refreshColors()
    this.refreshGlows()
  }

  /** Plano 2D. */
  showPlan(duration = 2.4) {
    const from = this.currentPose()
    const to = this.planPose()
    const wasSeat = this.mode === 'seat'
    this.mode = 'plan'
    this.activeSeat = null
    if (!wasSeat) {
      this.flyTo(from, this.mid(from, to), to, 0, 0, 0.6, () => this.planControls(to))
      return
    }
    const via = this.overviewPose()
    this.flyTo(from, via, to, 1, 0, duration, () => this.planControls(to))
  }

  /** Vista desde una butaca. Desde el plano hace la transición completa 2D -> 3D. */
  showSeat(id: string, duration = 2.8) {
    const to = this.seatPose(id)
    const from = this.currentPose()
    const fromPlan = this.mode === 'plan'
    this.mode = 'seat'
    this.activeSeat = id
    this.hoverOff()
    if (fromPlan) {
      this.flyTo(from, this.overviewPose(), to, this.morph, 1, duration, () => this.seatControls(to))
    } else {
      const via = this.mid(from, to)
      via.pos.y += 0.5
      this.flyTo(from, via, to, 1, 1, 1.1, () => this.seatControls(to))
    }
  }


  private currentPose(): Pose {
    return { pos: this.camera.position.clone(), target: this.controls.target.clone(), fov: this.camera.fov }
  }

  private mid(a: Pose, b: Pose): Pose {
    return {
      pos: a.pos.clone().lerp(b.pos, 0.5),
      target: a.target.clone().lerp(b.target, 0.5),
      fov: (a.fov + b.fov) / 2,
    }
  }

  /** Cenital, FOV muy cerrado y lejos: se ve plano como un mapa 2D. */
  private planPose(): Pose {
    const zMin = SCREEN_BAR_Z - 0.6
    const zMax = FIRST_ROW_Z + LAST_ROW * ROW_DEPTH + 0.6
    const halfX = colX(COLS - 1) + 0.55
    const vHalf = MathUtils.degToRad(PLAN_FOV / 2)
    const hHalf = Math.atan(Math.tan(vHalf) * this.camera.aspect)
    // margen para la barra superior y el botón inferior
    const dist = Math.max(halfX / Math.tan(hHalf), ((zMax - zMin) / 2) * (this.camera.aspect > 1 ? 1.18 : 1.32) / Math.tan(vHalf))
    const target = new Vector3(0, 0, (zMin + zMax) / 2 - 0.25)
    // Un mínimo desplazamiento en Z evita la singularidad de lookAt mirando recto hacia abajo.
    const pos = target.clone().add(new Vector3(0, dist, dist * 0.002))
    return { pos, target, fov: PLAN_FOV }
  }

  /** Punto de paso: vista aérea en perspectiva, por detrás de la sala. */
  private overviewPose(): Pose {
    const target = new Vector3(0, 1.2, 8)
    const dir = new Vector3(0, 0.8, 0.6).normalize()
    return { pos: target.clone().addScaledVector(dir, 20), target, fov: 50 }
  }

  private seatPose(id: string): Pose {
    const e = eyePosition(SEAT_BY_ID.get(id)!)
    return {
      pos: new Vector3(e.x, e.y, e.z),
      target: new Vector3(SCREEN_CENTER.x, SCREEN_CENTER.y, SCREEN_CENTER.z),
      fov: this.camera.aspect < 0.8 ? 72 : 58,
    }
  }

  private applyPose(p: Pose) {
    this.camera.position.copy(p.pos)
    this.controls.target.copy(p.target)
    this.camera.fov = p.fov
    this.updateNear()
    this.camera.lookAt(p.target)
  }

  private updateNear() {
    this.camera.near = MathUtils.clamp(this.camera.position.y * 0.01, 0.05, 1.5)
    this.camera.updateProjectionMatrix()
  }

  private flyTo(a: Pose, b: Pose, c: Pose, m0: number, m1: number, duration: number, done?: () => void) {
    const frame = (p: Pose) => p.pos.distanceTo(p.target) * Math.tan(MathUtils.degToRad(p.fov / 2))
    this.controls.enabled = false
    this.tween = {
      p: [a.pos, b.pos, c.pos],
      t: [a.target, b.target, c.target],
      s0: frame(a),
      s2: frame(c),
      m0,
      m1,
      start: performance.now(),
      duration: duration * 1000 * TIME_SCALE,
      done,
    }
  }

  private planControls(p: Pose) {
    const d = p.pos.distanceTo(p.target)
    Object.assign(this.controls, {
      enableRotate: false,
      enablePan: true,
      enableZoom: true,
      minDistance: d * 0.3,
      maxDistance: d * 1.15,
      minPolarAngle: 0,
      maxPolarAngle: Math.PI,
      minAzimuthAngle: -Infinity,
      maxAzimuthAngle: Infinity,
    })
    this.controls.mouseButtons.LEFT = MOUSE.PAN
    this.controls.touches.ONE = TOUCH.PAN
  }

  private seatControls(p: Pose) {
    // Orbitar alrededor de un punto pegado a los ojos = mirar alrededor desde la butaca.
    const dir = p.target.clone().sub(p.pos).normalize()
    this.controls.target.copy(p.pos).addScaledVector(dir, 0.01)
    this.camera.position.copy(p.pos)
    const theta = Math.atan2(-dir.x, -dir.z)
    Object.assign(this.controls, {
      enableRotate: true,
      enableZoom: false,
      enablePan: false,
      rotateSpeed: -0.35,
      minDistance: 0.01,
      maxDistance: 0.01,
      minAzimuthAngle: theta - 0.8,
      maxAzimuthAngle: theta + 0.8,
      minPolarAngle: Math.PI / 2 - 0.5,
      maxPolarAngle: Math.PI / 2 + 0.55,
    })
    this.controls.mouseButtons.LEFT = MOUSE.ROTATE
    this.controls.touches.ONE = TOUCH.ROTATE
  }

  // ---------------------------------------------------------------- selection visuals

  private refreshColors() {
    SEATS.forEach((seat, i) => {
      const sel = this.selected.has(seat.id)
      let c = SEAT_COLORS[seat.status]
      if (sel) c = SEAT_COLORS.selected
      else if (i === this.hoveredIndex && seat.status === 'available') c = SEAT_COLORS.hover
      this.seatsMesh.setColorAt(i, c)
      if (seat.status !== 'blocked') {
        this.seatLabels[i].material.color.copy(sel ? LABEL_COLORS.selected : LABEL_COLORS[seat.status])
      }
    })
    this.seatsMesh.instanceColor!.needsUpdate = true
  }

  private refreshGlows() {
    for (const [i, g] of this.glows) {
      if (!this.selected.has(SEATS[i].id)) {
        g.material.dispose()
        this.scene.remove(g)
        this.glows.delete(i)
      }
    }
    SEATS.forEach((seat, i) => {
      if (!this.selected.has(seat.id) || this.glows.has(i)) return
      const g = new Sprite(
        new SpriteMaterial({ map: this.glowTex, transparent: true, blending: AdditiveBlending, depthWrite: false }),
      )
      g.scale.setScalar(1.1)
      this.glows.set(i, g)
      this.scene.add(g)
    })
    this.applyMorph(this.morph)
  }

  // ---------------------------------------------------------------- input

  private pick(clientX: number, clientY: number): number {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    return this.raycaster.intersectObject(this.seatsMesh, false)[0]?.instanceId ?? -1
  }

  private get canPick() {
    return this.mode === 'plan' && !this.tween
  }

  private onPointerDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY, t: performance.now() }
  }

  private onPointerUp = (e: PointerEvent) => {
    const d = this.down
    this.down = null
    if (!d || !this.canPick) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 600) return
    const i = this.pick(e.clientX, e.clientY)
    if (i >= 0) this.cb.onSeatTap(SEATS[i].id)
  }

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || this.down || !this.canPick) return
    const i = this.pick(e.clientX, e.clientY)
    if (i !== this.hoveredIndex) {
      this.hoveredIndex = i
      this.refreshColors()
      this.renderer.domElement.style.cursor = i >= 0 && SEATS[i].status === 'available' ? 'pointer' : ''
    }
    this.cb.onHover(i >= 0 ? SEATS[i].id : null, e.clientX, e.clientY)
  }

  private hoverOff() {
    if (this.hoveredIndex !== -1) {
      this.hoveredIndex = -1
      this.refreshColors()
    }
    this.renderer.domElement.style.cursor = ''
    this.cb.onHover(null, 0, 0)
  }

  private onPointerLeave = () => this.hoverOff()

  private clampTarget = () => {
    if (this.mode !== 'plan' || this.tween) return
    const t = this.controls.target
    const before = t.clone()
    t.x = MathUtils.clamp(t.x, -ROOM_HALF_WIDTH + 1, ROOM_HALF_WIDTH - 1)
    t.z = MathUtils.clamp(t.z, SCREEN_BAR_Z, BACK_WALL_Z - 1)
    this.camera.position.add(t.clone().sub(before))
  }

  private onResize = () => {
    const { clientWidth: w, clientHeight: h } = this.container
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    if (this.mode === 'plan' && !this.tween) {
      const p = this.planPose()
      this.applyPose(p)
      this.planControls(p)
    } else if (this.mode === 'seat' && !this.tween && this.activeSeat) {
      this.camera.fov = this.seatPose(this.activeSeat).fov
    }
    this.camera.updateProjectionMatrix()
  }

  // ---------------------------------------------------------------- loop

  private frame = () => {
    const now = performance.now()
    const t = now / 1000
    this.screenMat.uniforms.uTime.value = t
    if (this.morph > 0.99) this.screenLight.intensity = 26 + Math.sin(t * 1.7) * 3 + Math.sin(t * 5.3) * 1.5

    // El haz del proyector aparece suavemente una vez sentado (no durante la bajada desde el plano).
    const beamMat = this.beam.material as MeshBasicMaterial
    const beamOn = this.mode === 'seat' && (!this.tween || this.tween.m0 === this.tween.m1)
    beamMat.opacity += ((beamOn ? 0.025 : 0) - beamMat.opacity) * (beamOn ? 0.03 : 0.2)

    const pulse = 1.1 * (1 + Math.sin(t * 3) * 0.08)
    for (const g of this.glows.values()) g.scale.setScalar(pulse)

    if (this.tween) {
      const tw = this.tween
      const raw = Math.min(1, (now - tw.start) / tw.duration)
      const k = ease(raw)
      bezier(tw.p[0], tw.p[1], tw.p[2], k, this.camera.position)
      bezier(tw.t[0], tw.t[1], tw.t[2], k, this.controls.target)
      const dist = this.camera.position.distanceTo(this.controls.target)
      const s = tw.s0 + (tw.s2 - tw.s0) * k
      this.camera.fov = MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan(s / dist)), 4, 85)
      this.updateNear()
      this.camera.lookAt(this.controls.target)

      // 2D -> 3D: la sala se levanta en la primera parte (antes de bajar a la butaca).
      // 3D -> 2D: se aplana en la segunda parte (cuando la cámara ya subió).
      if (tw.m0 !== tw.m1) {
        const w = tw.m1 > tw.m0 ? smooth(0.05, 0.6, raw) : smooth(0.35, 0.95, raw)
        this.applyMorph(tw.m0 + (tw.m1 - tw.m0) * w)
      }

      if (raw >= 1) {
        this.tween = null
        if (tw.m0 !== tw.m1) this.applyMorph(tw.m1)
        tw.done?.()
        this.cb.onSettled(this.mode)
        this.updateNear()
        this.controls.enabled = true
        this.controls.update()
      }
    } else {
      this.controls.update()
    }

    this.renderer.render(this.scene, this.camera)
  }

  /** Coordenadas de pantalla del cojín de una butaca (para pruebas automatizadas). */
  seatToScreen(id: string) {
    const i = SEATS.findIndex((s) => s.id === id)
    const p = seatPose(SEATS[i], this.morph)
    const v = this.tmp.set(p.x, p.y + 0.45, p.z - 0.05).project(this.camera)
    const rect = this.renderer.domElement.getBoundingClientRect()
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height }
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.ro.disconnect()
    const canvas = this.renderer.domElement
    canvas.removeEventListener('pointerdown', this.onPointerDown)
    canvas.removeEventListener('pointerup', this.onPointerUp)
    canvas.removeEventListener('pointermove', this.onPointerMove)
    canvas.removeEventListener('pointerleave', this.onPointerLeave)
    this.controls.dispose()
    this.scene.traverse((o) => {
      const mesh = o as Mesh
      mesh.geometry?.dispose()
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
      mats.forEach((m) => {
        ;(m as MeshBasicMaterial).map?.dispose()
        m.dispose()
      })
    })
    this.renderer.dispose()
    canvas.remove()
  }
}
