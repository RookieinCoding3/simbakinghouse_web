/** One line-icon set for the admin (24px grid, 1.7 stroke). */
const PATHS = {
  today: 'M4 11l8-7 8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z',
  orders: 'M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9 8.5h6M9 12.5h6',
  products: 'M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7zM8 8h.01',
  stock: 'M3.5 7.5l8.5-4 8.5 4v9l-8.5 4-8.5-4zM3.5 7.5l8.5 4 8.5-4M12 11.5v9',
  expiry: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  promos: 'M6.5 17.5l11-11M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16 17.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  reports: 'M4.5 20h15M7 16.5v-5M12 16.5v-10M17 16.5v-7',
  settings: 'M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9M15 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.4-3.6 3-5.5 6.5-5.5s6.100 1.900 6.500 5.500M16 4.500a3.500 3.500 0 0 1 0 6.500M18.500 15c1.800.800 2.800 2.500 3 5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  scan: 'M4 8.500V4.500h4M16 4.500h4v4M20 15.500v4h-4M8 19.500H4v-4M7.500 12h9',
  shop: 'M14 4.500h5.500V10M19.500 4.500L11 13M17 14v5.500H4.500V7H10',
  signout: 'M10 4.500H5v15h5M14.500 8l4 4-4 4M18.500 12H9.500',
  bell: 'M6 16.500V11a6 6 0 1 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4',
  bellOff: 'M6 16.500V11c0-1 .200-1.900.600-2.700M9.500 5.500A6 6 0 0 1 18 11v4M4 4l16 16M4.500 18H15M10 20.500h4',
} as const
export type AdminIconName = keyof typeof PATHS

export function AdminIcon({ name, className = 'w-[22px] h-[22px]' }: { name: AdminIconName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 2.6 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
