const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const IconBack = () => (
  <svg {...base}><path d="M15 18l-6-6 6-6" /></svg>
)
export const IconShare = () => (
  <svg {...base}><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6" /></svg>
)
export const IconCalendar = () => (
  <svg {...base} width={15} height={15}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></svg>
)
export const IconUser = () => (
  <svg {...base} width={15} height={15}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
)
export const IconFilm = () => (
  <svg {...base} width={15} height={15}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></svg>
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
export const IconNext = () => (
  <svg {...base} width={16} height={16}><path d="M9 18l6-6-6-6" /></svg>
)
