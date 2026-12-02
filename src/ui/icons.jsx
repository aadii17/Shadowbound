export function PowerIcon({ name, size = 30 }) {
  const common = { width: size, height: size, viewBox: '0 0 32 32', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
  switch (name) {
    case 'telekinesis':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="4" fill="currentColor" stroke="none" />
          <path d="M16 5a11 11 0 0 1 11 11" />
          <path d="M16 27A11 11 0 0 1 5 16" />
          <path d="M23 9.5l4 6.5-7 -1" />
          <path d="M9 22.5l-4-6.5 7 1" />
        </svg>
      )
    case 'fire':
      return (
        <svg {...common}>
          <path d="M16 4c1 5 7 7 7 14a7 7 0 0 1-14 0c0-4 2-6 4-8 0 3 1 4 3 5 0-4-1-7 0-11z" fill="currentColor" fillOpacity="0.25" />
          <path d="M16 20c1 1.5 3 2.5 3 4.5a3 3 0 0 1-6 0c0-1.5 1.5-3 3-4.5z" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'frost':
      return (
        <svg {...common}>
          <path d="M16 4v24M5.6 10l20.8 12M5.6 22l20.8-12" />
          <path d="M13 6l3 3 3-3M13 26l3-3 3 3" />
        </svg>
      )
    case 'blink':
      return (
        <svg {...common}>
          <path d="M6 22c4-2 6-10 10-12" strokeDasharray="2 3" />
          <path d="M18 8l8 2-5 6" />
          <circle cx="8" cy="22" r="2.5" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'echo':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="3" fill="currentColor" stroke="none" />
          <circle cx="16" cy="16" r="8" strokeOpacity="0.8" />
          <circle cx="16" cy="16" r="13" strokeOpacity="0.45" />
        </svg>
      )
    case 'lock':
      return (
        <svg {...common} width={size * 0.55} height={size * 0.55}>
          <rect x="7" y="14" width="18" height="13" rx="2" fill="currentColor" fillOpacity="0.3" />
          <path d="M11 14v-4a5 5 0 0 1 10 0v4" />
        </svg>
      )
    case 'potion':
      return (
        <svg {...common}>
          <path d="M13 4h6M14 4v6l-6 9a5 5 0 0 0 4 8h8a5 5 0 0 0 4-8l-6-9V4" />
          <path d="M10 20h12" />
        </svg>
      )
    default:
      return null
  }
}
