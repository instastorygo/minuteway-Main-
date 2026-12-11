type IconName =
  | 'grid' | 'box' | 'layers' | 'inbox' | 'badge' | 'plug' | 'apps' | 'chart' | 'user'
  | 'search' | 'cart' | 'store' | 'shield' | 'flag' | 'check' | 'plus' | 'arrow' | 'globe'

const paths: Record<IconName, string> = {
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  box: 'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 18l9 5 9-5',
  inbox: 'M4 4h16v12H4zM4 16l3 4h10l3-4M8 10h8',
  badge: 'M12 3l2.2 2.2 3.1-.4.4 3.1L20 12l-2.3 2.1-.4 3.1-3.1-.4L12 19l-2.2-2.2-3.1.4-.4-3.1L4 12l2.3-2.1.4-3.1 3.1.4L12 3zM9 12l2 2 4-4',
  plug: 'M9 2v6M15 2v6M6 8h12v4a6 6 0 01-12 0V8zM12 18v4',
  apps: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  user: 'M20 21a8 8 0 10-16 0M12 3a4 4 0 100 8 4 4 0 000-8z',
  search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
  cart: 'M3 3h2l2.4 12.2a2 2 0 002 1.8h8.8a2 2 0 002-1.6L22 7H6M10 21a1 1 0 100-2 1 1 0 000 2zM18 21a1 1 0 100-2 1 1 0 000 2z',
  store: 'M3 9l2-5h14l2 5M3 9h18v11H3zM9 20v-6h6v6',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  check: 'M4 12l5 5L20 6',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.5 2.4 3.8 5.4 3.8 9S14.5 18.6 12 21c-2.5-2.4-3.8-5.4-3.8-9S9.5 5.4 12 3z',
}

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

const categoryIcons: Record<string, IconName> = {
  devices: 'box',
  shirt: 'layers',
  home: 'store',
  palette: 'badge',
  sparkles: 'check',
  basket: 'cart',
  factory: 'grid',
  package: 'box',
  sofa: 'store',
  gift: 'badge',
}

export function CategoryIcon({ name, size = 20 }: { name: string; size?: number }) {
  return <Icon name={categoryIcons[name] ?? 'box'} size={size} />
}
