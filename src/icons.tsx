const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const IconBack = () => (
  <svg {...base}><path d="M15 18l-6-6 6-6" /></svg>
)
export const IconCalendar = () => (
  <svg {...base} width={15} height={15}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></svg>
)
export const IconUser = () => (
  <svg {...base} width={15} height={15}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
)
export const IconChevron = () => (
  <svg {...base} width={12} height={12}><path d="M6 9l6 6 6-6" /></svg>
)
export const IconCube = () => (
  <svg {...base} width={16} height={16}><path d="M12 2l9 5v10l-9 5-9-5V7l9-5z" /><path d="M3 7l9 5 9-5M12 12v10" /></svg>
)
export const IconGrid = () => (
  <svg {...base} width={16} height={16}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
)
export const IconPrev = () => (
  <svg {...base} width={16} height={16}><path d="M15 18l-6-6 6-6" /></svg>
)
const ARROW_ROT = { up: 0, right: 90, down: 180, left: 270 } as const
export const IconArrow = ({ dir }: { dir: keyof typeof ARROW_ROT }) => (
  <svg {...base} width={22} height={22} className={`look-arrow ${dir}`} style={{ rotate: `${ARROW_ROT[dir]}deg` }}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
)
export const IconNext = () => (
  <svg {...base} width={16} height={16}><path d="M9 18l6-6-6-6" /></svg>
)
