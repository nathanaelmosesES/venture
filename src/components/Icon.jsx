// Kumpulan icon garis (SVG) — tidak ada emoji sama sekali.
export default function Icon({ name, size = 24, className }) {
  const p = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
  }

  switch (name) {
    // ---- Bahan ----
    case 'coffee':
      return (
        <svg {...p}>
          <path d="M4 9h12v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V9Z" />
          <path d="M16 10h2.5a2.5 2.5 0 0 1 0 5H16" />
          <path d="M7 3c.6.9.6 1.6 0 2.5M11 3c.6.9.6 1.6 0 2.5" />
        </svg>
      )
    case 'milk':
      return (
        <svg {...p}>
          <path d="M8 3h8M9 3l-1 3v13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V6l-1-3" />
          <path d="M8 8h10" />
          <path d="M13 12h2v3h-2z" />
        </svg>
      )
    case 'sugar':
      return (
        <svg {...p}>
          <path d="M12 3 4 7v10l8 4 8-4V7l-8-4Z" />
          <path d="M4 7l8 4 8-4M12 11v10" />
        </svg>
      )
    case 'water':
      return (
        <svg {...p}>
          <path d="M12 3s6 6.4 6 10.3A6 6 0 0 1 6 13.3C6 9.4 12 3 12 3Z" />
        </svg>
      )
    case 'ice':
      return (
        <svg {...p}>
          <path d="M12 2v20M4 7l16 10M20 7 4 17" />
          <path d="M12 6l2.2-2.2M12 6 9.8 3.8M12 18l2.2 2.2M12 18l-2.2 2.2" />
        </svg>
      )

    // ---- Preset ----
    case 'espresso':
      return (
        <svg {...p}>
          <path d="M6 11h8v3a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4v-3Z" />
          <path d="M14 12h2a2 2 0 0 1 0 4h-2" />
          <path d="M9 5c.5.8.5 1.4 0 2.2" />
        </svg>
      )
    case 'americano':
      return (
        <svg {...p}>
          <path d="M4 9h13v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V9Z" />
          <path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" />
          <path d="M7 12h6" />
        </svg>
      )
    case 'latte':
      return (
        <svg {...p}>
          <path d="M7 3h10l-1 17a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1L7 3Z" />
          <path d="M7.4 10h9.2" />
        </svg>
      )
    case 'cappuccino':
      return (
        <svg {...p}>
          <path d="M4 11h12v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3Z" />
          <path d="M16 12h2.5a2.5 2.5 0 0 1 0 5H16" />
          <path d="M5 9c1.5-1.5 3-1.5 4.5 0S12 10.5 13.5 9" />
        </svg>
      )
    case 'mocha':
      return (
        <svg {...p}>
          <path d="M4 9h13v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V9Z" />
          <path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" />
          <path d="M8 12l1.5 1.5L8 15M13 12l-1.5 1.5L13 15" />
        </svg>
      )
    case 'glass':
      return (
        <svg {...p}>
          <path d="M8 3h8l-1 17a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1L8 3Z" />
          <path d="M14 3v18" />
        </svg>
      )

    // ---- Logo: persen bergaya biji kopi ----
    case 'percent':
      return (
        <svg {...p} strokeWidth={1.9}>
          <path d="M6.5 17.5 17.5 6.5" />
          <circle cx="8.6" cy="8.6" r="3.3" />
          <path d="M8.6 5.6c-.9 1.9-.9 4.1 0 6" />
          <circle cx="15.4" cy="15.4" r="3.3" />
          <path d="M15.4 12.4c-.9 1.9-.9 4.1 0 6" />
        </svg>
      )

    // ---- UI ----
    case 'reset':
      return (
        <svg {...p}>
          <path d="M4 4v5h5" />
          <path d="M4.6 13a8 8 0 1 0 1.3-6.3L4 9" />
        </svg>
      )
    case 'bolt':
      return (
        <svg {...p}>
          <path d="M13 3 5 13h6l-1 8 8-11h-6l1-7Z" />
        </svg>
      )
    case 'tag':
      return (
        <svg {...p}>
          <path d="M3 12 12 3h6a3 3 0 0 1 3 3v6l-9 9-9-9Z" />
          <circle cx="16.5" cy="7.5" r="1.2" />
        </svg>
      )
    case 'list':
      return (
        <svg {...p}>
          <path d="M9 6h11M9 12h11M9 18h11" />
          <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth={2.6} />
        </svg>
      )
    case 'download':
      return (
        <svg {...p}>
          <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
        </svg>
      )
    case 'search':
      return (
        <svg {...p}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      )
    case 'trash':
      return (
        <svg {...p}>
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" />
        </svg>
      )
    case 'close':
      return (
        <svg {...p}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      )
    case 'check':
      return (
        <svg {...p} strokeWidth={2.2}>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )
    case 'cup':
      return (
        <svg {...p}>
          <path d="M4 9h13v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V9Z" />
          <path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" />
        </svg>
      )
    default:
      return null
  }
}
