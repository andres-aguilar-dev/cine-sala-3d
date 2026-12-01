import { useCallback, useEffect, useRef, useState } from 'react'
import { PRICE, SEAT_BY_ID, SEATS } from './data/layout.ts'
import { TheaterScene, type ViewMode } from './three/TheaterScene.ts'
import {
  IconArrow,
  IconBack,
  IconCalendar,
  IconChevron,
  IconCube,
  IconGrid,
  IconNext,
  IconPrev,
  IconUser,
} from './icons.tsx'

const MAX_TICKETS = 8
const LOOK_KEY = 'cine3d.lookLearned'
const cop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
const money = (n: number) => cop.format(n)
const seatLabel = (id: string) => {
  const s = SEAT_BY_ID.get(id)!
  return `Fila ${s.row} · Butaca ${s.number}`
}

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<TheaterScene | null>(null)

  const [selected, setSelected] = useState<string[]>([])
  const [tickets, setTickets] = useState(2)
  const [view, setView] = useState<ViewMode>('plan')
  const [activeSeat, setActiveSeat] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [settled, setSettled] = useState(true)

  const toastTimer = useRef(0)
  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 1800)
  }, [])

  // Callbacks siempre frescos sin recrear la escena.
  const handlers = useRef({
    onSeatTap: (_id: string) => {},
    onHover: (_id: string | null, _x: number, _y: number) => {},
    onSettled: () => setSettled(true),
    onLook: () => {},
  })
  handlers.current.onSeatTap = (id) => {
    const seat = SEAT_BY_ID.get(id)!
    if (seat.status === 'occupied') return showToast(`${id} ya está ocupada`)
    if (seat.status === 'blocked') return showToast(`${id} no está disponible`)
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-tickets)))
  }
  handlers.current.onHover = (id, x, y) => {
    setHoverId(id)
    const el = tooltipRef.current
    if (el) el.style.transform = `translate(${x + 14}px, ${y + 14}px)`
  }

  useEffect(() => {
    const scene = new TheaterScene(stageRef.current!, {
      onSeatTap: (id) => handlers.current.onSeatTap(id),
      onHover: (id, x, y) => handlers.current.onHover(id, x, y),
      onSettled: () => handlers.current.onSettled(),
      onLook: () => handlers.current.onLook(),
    })
    sceneRef.current = scene
    if (import.meta.env.DEV) (window as unknown as { __scene: TheaterScene }).__scene = scene
    return () => {
      scene.dispose()
      sceneRef.current = null
    }
  }, [])

  // Guía "puedes mover la cámara": se muestra en 3D hasta que el usuario mueve la cámara una vez.
  // Ese aprendizaje se recuerda (también entre visitas) y la guía no vuelve a salir.
  const [lookLearned, setLookLearned] = useState(() => {
    try {
      return localStorage.getItem(LOOK_KEY) === '1'
    } catch {
      return false
    }
  })
  handlers.current.onLook = () => {
    if (lookLearned) return
    setLookLearned(true)
    try {
      localStorage.setItem(LOOK_KEY, '1')
    } catch {
      /* sin almacenamiento: solo dura esta sesión */
    }
  }

  const viewFrom = useCallback(
    (id: string) => {
      setView('seat')
      setActiveSeat(id)
      setSettled(false)
      sceneRef.current?.showSeat(id)
    },
    [],
  )

  const backToPlan = useCallback(() => {
    setView('plan')
    setActiveSeat(null)
    setSettled(false)
    sceneRef.current?.showPlan()
  }, [])

  // Selección -> escena. Si la butaca que se está viendo deja de estar elegida, cambia o vuelve al plano.
  useEffect(() => {
    sceneRef.current?.setSelection(selected)
    if (view !== 'seat' || !activeSeat || selected.includes(activeSeat)) return
    if (selected.length) viewFrom(selected[selected.length - 1])
    else backToPlan()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])

  useEffect(() => {
    setSelected((prev) => (prev.length > tickets ? prev.slice(-tickets) : prev))
  }, [tickets])

  const hoverSeat = hoverId ? SEAT_BY_ID.get(hoverId) : undefined
  const available = SEATS.filter((s) => s.status === 'available').length
  const missing = tickets - selected.length
  const activeIndex = activeSeat ? selected.indexOf(activeSeat) : -1
  const step = (d: number) => viewFrom(selected[(activeIndex + d + selected.length) % selected.length])

  return (
    <div className="app">
      <div className="stage" ref={stageRef}>
        <header className="topbar">
          <button className="icon-btn" aria-label="Volver" onClick={() => showToast('Prototipo: sin navegación')}>
            <IconBack />
          </button>
          <div className="title">
            <strong>Horizonte Rojo</strong>
            <span>Sala 4 · Cine Centro</span>
          </div>
          <span aria-hidden />
        </header>

        <div className="chips">
          <button className="chip">
            <IconCalendar /> Mar, 1 dic · 19:00 <IconChevron />
          </button>
          <div className="chip stepper" aria-label="Entradas">
            <IconUser />
            <button aria-label="Menos" disabled={tickets <= 1} onClick={() => setTickets((n) => n - 1)}>
              −
            </button>
            <span>{tickets}</span>
            <button aria-label="Más" disabled={tickets >= MAX_TICKETS} onClick={() => setTickets((n) => n + 1)}>
              +
            </button>
          </div>
        </div>

        {view === 'seat' && activeSeat && settled && (
          <div className="seat-hint" key={activeSeat}>
            <strong>{seatLabel(activeSeat)}</strong>
          </div>
        )}

        {view === 'seat' && settled && !lookLearned && (
          <div className="look-hint" aria-label="Puedes mover la cámara deslizando">
            <IconArrow dir="up" />
            <div className="look-row">
              <IconArrow dir="left" />
              <span className="look-finger" />
              <IconArrow dir="right" />
            </div>
            <IconArrow dir="down" />
          </div>
        )}

        {view === 'plan' ? (
          selected.length > 0 && (
            <button className="mode-btn" onClick={() => viewFrom(selected[0])}>
              <IconCube /> Ver en 3D
            </button>
          )
        ) : (
          <button className="mode-btn" onClick={backToPlan}>
            <IconGrid /> Volver al plano
          </button>
        )}

        <div className={`tooltip ${hoverSeat ? 'on' : ''}`} ref={tooltipRef}>
          {hoverSeat && (
            <>
              <strong>{seatLabel(hoverSeat.id)}</strong>
              <span>
                {hoverSeat.status === 'available'
                  ? money(PRICE)
                  : hoverSeat.status === 'occupied'
                    ? 'Ocupada'
                    : 'No disponible'}
              </span>
            </>
          )}
        </div>

        {toast && <div className="toast">{toast}</div>}
      </div>

      <section className="sheet">
        {view === 'plan' ? (
          <div className="legend">
            <span><i className="dot available" /> Disponible</span>
            <span><i className="dot selected" /> Tu selección</span>
            <span><i className="dot occupied" /> Ocupada</span>
            <span className="muted">{available} libres</span>
          </div>
        ) : (
          <div className="legend">
            <span className="muted">
              Viendo desde {activeIndex + 1} de {selected.length} butacas
            </span>
          </div>
        )}

        <div className="picked">
          {view === 'seat' && selected.length > 1 && (
            <button className="nav-btn" aria-label="Butaca anterior" onClick={() => step(-1)}>
              <IconPrev />
            </button>
          )}
          {selected.length === 0 ? (
            <p className="muted">Toca {tickets === 1 ? 'una butaca' : `${tickets} butacas`} en el plano</p>
          ) : (
            selected.map((id) =>
              view === 'seat' ? (
                <button
                  key={id}
                  className={`seat-chip ${activeSeat === id ? 'active' : ''}`}
                  onClick={() => viewFrom(id)}
                >
                  <b>{id}</b>
                </button>
              ) : (
                <span key={id} className="seat-chip">
                  <b>{id}</b>
                  <button
                    aria-label={`Quitar ${id}`}
                    className="x"
                    onClick={() => setSelected((prev) => prev.filter((x) => x !== id))}
                  >
                    ×
                  </button>
                </span>
              ),
            )
          )}
          {view === 'seat' && selected.length > 1 && (
            <button className="nav-btn" aria-label="Butaca siguiente" onClick={() => step(1)}>
              <IconNext />
            </button>
          )}
        </div>

        <div className="cta-row">
          <div className="total">
            <small>
              {selected.length} × {money(PRICE)}
            </small>
            <strong>{money(selected.length * PRICE)}</strong>
          </div>
          <button
            className="cta"
            disabled={missing > 0}
            onClick={() => showToast(`Reserva simulada: ${selected.join(', ')}`)}
          >
            {missing > 0 ? `Elige ${missing} más` : 'Continuar'}
          </button>
        </div>
      </section>
    </div>
  )
}
