/** "just now", "25 min ago", "3 h ago", "2 days ago". */
export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.floor((now - Date.parse(iso)) / 60_000)
  if (!Number.isFinite(min)) return ''
  if (min < 2) return 'just now'
  if (min < 60) return `${min} min ago`
  if (min < 48 * 60) return `${Math.floor(min / 60)} h ago`
  return `${Math.floor(min / 1440)} days ago`
}

/** The pickup time (KL) has gone by. With no time, the whole day counts. */
export function pickupPassed(date: string | null, time: string | null, now = Date.now()): boolean {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const t = Date.parse(`${date}T${time && /^\d{2}:\d{2}$/.test(time) ? time : '23:59'}:00+08:00`)
  return Number.isFinite(t) && t < now
}
