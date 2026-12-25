// Pickup slots: one set of pure functions shared by the checkout page (what
// to offer) and the order API (what to accept), so the two can never
// disagree. Everything is Malaysian time (UTC+8, no daylight saving).
//
// Stored in settings/shop.pickup and edited in Admin → Store Settings:
//   - morning session (6:30 AM – 1:00 PM by default), on every day
//   - afternoon session (3:00 – 5:30 PM by default), off unless Sim turns it
//     on for a date (afternoonDates) or for every day
//   - slot length, how far ahead of now today's slots must be (buffer),
//     slots switched off, closed dates, and how many days ahead to offer.

export type SessionId = 'morning' | 'afternoon'

export interface PickupSession {
  /** "HH:MM", 24-hour. */
  start: string
  end: string
  /** On every open day. The afternoon is off by default and is turned on
   *  for single dates through afternoonDates instead. */
  everyDay: boolean
}

export interface PickupSettings {
  intervalMinutes: number
  /** Today's slots are offered only if they start at least this far ahead. */
  bufferMinutes: number
  /** How many days (today included) the checkout offers. */
  daysAhead: number
  morning: PickupSession
  afternoon: PickupSession
  /** "YYYY-MM-DD": dates when the afternoon session is on. */
  afternoonDates: string[]
  /** "HH:MM" slot start times switched off on every day. */
  disabledSlots: string[]
  /** "YYYY-MM-DD": the shop takes no pickups on these dates. */
  closedDates: string[]
}

export interface PickupSlot {
  date: string
  start: string
  end: string
  session: SessionId
  /** "6:30 – 7:00 AM", "12:30 – 1:00 PM", "11:30 AM – 12:00 PM". */
  label: string
}

export interface PickupDay {
  date: string
  slots: PickupSlot[]
}

export const INTERVAL_OPTIONS = [15, 20, 30, 45, 60] as const
const MAX_LIST = 400
const KL_OFFSET_MS = 8 * 3600_000

export const DEFAULT_PICKUP: PickupSettings = {
  intervalMinutes: 30,
  bufferMinutes: 60,
  daysAhead: 14,
  morning: { start: '06:30', end: '13:00', everyDay: true },
  afternoon: { start: '15:00', end: '17:30', everyDay: false },
  afternoonDates: [],
  disabledSlots: [],
  closedDates: [],
}

// ---------- time helpers ----------

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function fromMinutes(mins: number): string {
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
}

/** "06:30" → "6:30 AM". */
export function formatClock(hhmm: string): string {
  const mins = toMinutes(hhmm)
  const h = Math.floor(mins / 60)
  const period = h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(mins % 60).padStart(2, '0')} ${period}`
}

/** "6:30 AM" (how settings/shop stores opening hours) → "06:30". */
export function displayTo24h(display: string): string | null {
  const m = display.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!m) return null
  let h = Number(m[1]) % 12
  if (m[3].toUpperCase() === 'PM') h += 12
  return fromMinutes(h * 60 + Number(m[2]))
}

export function slotLabel(start: string, end: string): string {
  const a = formatClock(start)
  const b = formatClock(end)
  const [aTime, aPeriod] = a.split(' ')
  const [bTime, bPeriod] = b.split(' ')
  return aPeriod === bPeriod ? `${aTime} – ${bTime} ${bPeriod}` : `${a} – ${b}`
}

/** Malaysian calendar date and minutes after midnight for an instant. */
export function klNow(now: number): { date: string; minutes: number } {
  const kl = new Date(now + KL_OFFSET_MS)
  return { date: kl.toISOString().slice(0, 10), minutes: kl.getUTCHours() * 60 + kl.getUTCMinutes() }
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** "Today", "Tomorrow", or "Wed 24 Dec". */
export function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === addDays(today, 1)) return 'Tomorrow'
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** "Wed, 24 Dec 2026". */
export function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

// ---------- reading settings ----------

function readSession(v: unknown, fallback: PickupSession): PickupSession {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const start = typeof o.start === 'string' && HHMM.test(o.start) ? o.start : fallback.start
  const end = typeof o.end === 'string' && HHMM.test(o.end) ? o.end : fallback.end
  if (toMinutes(end) <= toMinutes(start)) return fallback
  return { start, end, everyDay: typeof o.everyDay === 'boolean' ? o.everyDay : fallback.everyDay }
}

function readList(v: unknown, pattern: RegExp): string[] {
  if (!Array.isArray(v)) return []
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && pattern.test(x)))].sort().slice(0, MAX_LIST)
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fallback
}

/**
 * settings/shop.pickup as saved by the admin, with safe defaults for
 * anything missing or malformed. Shops that saved opening hours before
 * slots existed get a morning session from those hours (legacyHours).
 */
export function readPickupSettings(raw: unknown, legacyHours?: { opensAt: string; closesAt: string }): PickupSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  let morningFallback = DEFAULT_PICKUP.morning
  if (!o.morning && legacyHours) {
    const start = displayTo24h(legacyHours.opensAt)
    const end = displayTo24h(legacyHours.closesAt)
    if (start && end && toMinutes(end) > toMinutes(start)) morningFallback = { start, end, everyDay: true }
  }
  const interval = clampInt(o.intervalMinutes, 5, 240, DEFAULT_PICKUP.intervalMinutes)
  return {
    intervalMinutes: (INTERVAL_OPTIONS as readonly number[]).includes(interval) ? interval : DEFAULT_PICKUP.intervalMinutes,
    bufferMinutes: clampInt(o.bufferMinutes, 0, 24 * 60, DEFAULT_PICKUP.bufferMinutes),
    daysAhead: clampInt(o.daysAhead, 1, 60, DEFAULT_PICKUP.daysAhead),
    morning: readSession(o.morning, morningFallback),
    afternoon: readSession(o.afternoon, DEFAULT_PICKUP.afternoon),
    afternoonDates: readList(o.afternoonDates, DATE),
    disabledSlots: readList(o.disabledSlots, HHMM),
    closedDates: readList(o.closedDates, DATE),
  }
}

// ---------- slots ----------

/** Every slot a session has on a day (before switches and closed dates). */
export function sessionSlots(session: PickupSession, intervalMinutes: number): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = []
  const end = toMinutes(session.end)
  for (let t = toMinutes(session.start); t + intervalMinutes <= end; t += intervalMinutes) {
    out.push({ start: fromMinutes(t), end: fromMinutes(t + intervalMinutes) })
  }
  return out
}

export function afternoonOn(s: PickupSettings, date: string): boolean {
  return s.afternoon.everyDay || s.afternoonDates.includes(date)
}

/** The slots a date has, ignoring the clock (closed date → none). */
export function slotsForDate(s: PickupSettings, date: string): PickupSlot[] {
  if (s.closedDates.includes(date)) return []
  const out: PickupSlot[] = []
  const add = (session: SessionId) =>
    sessionSlots(s[session], s.intervalMinutes)
      .filter((x) => !s.disabledSlots.includes(x.start))
      .forEach((x) => out.push({ date, ...x, session, label: slotLabel(x.start, x.end) }))
  if (s.morning.everyDay) add('morning')
  if (afternoonOn(s, date)) add('afternoon')
  return out.sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
}

/**
 * The days and slots to offer now: today's slots only if they start at
 * least bufferMinutes from now; days with nothing left are skipped, so the
 * first day offered is the earliest open one (today, or the next open day).
 */
export function availableDays(s: PickupSettings, now: number = Date.now()): PickupDay[] {
  const { date: today, minutes } = klNow(now)
  const days: PickupDay[] = []
  for (let i = 0; i < s.daysAhead; i++) {
    const date = addDays(today, i)
    const slots = slotsForDate(s, date).filter((x) => i > 0 || toMinutes(x.start) >= minutes + s.bufferMinutes)
    if (slots.length) days.push({ date, slots })
  }
  return days
}

export interface CalendarDay {
  date: string
  /** open: can be booked now (the same rule as availableDays). */
  slots: (PickupSlot & { open: boolean })[]
}

/** Every day the checkout shows, including what can't be booked any more
 *  (greyed out there): closed days have no slots, past times are not open. */
export function calendarDays(s: PickupSettings, now: number = Date.now()): CalendarDay[] {
  const { date: today } = klNow(now)
  const open = new Map(availableDays(s, now).map((d) => [d.date, new Set(d.slots.map((x) => x.start))]))
  return Array.from({ length: s.daysAhead }, (_, i) => {
    const date = addDays(today, i)
    return { date, slots: slotsForDate(s, date).map((x) => ({ ...x, open: !!open.get(date)?.has(x.start) })) }
  })
}

export const DAY_PARTS = [
  { id: 'early', name: 'Early' },
  { id: 'late', name: 'Late morning' },
  { id: 'midday', name: 'Midday' },
  { id: 'afternoon', name: 'Afternoon' },
] as const
export type DayPart = (typeof DAY_PARTS)[number]['id']

/** Splits a day so only a few times show at once. */
export function dayPart(start: string): DayPart {
  const m = toMinutes(start)
  return m < 9 * 60 ? 'early' : m < 11 * 60 ? 'late' : m < 14 * 60 ? 'midday' : 'afternoon'
}

/**
 * Server check for a submitted pickup: the slot must exist on that date and
 * still be offered. `graceMinutes` forgives the minutes a customer spends
 * filling in checkout after picking the slot (it was offered when chosen).
 */
export function checkSlot(
  s: PickupSettings,
  date: unknown,
  start: unknown,
  now: number = Date.now(),
  graceMinutes = 15,
): { ok: true; slot: PickupSlot } | { ok: false; error: string } {
  if (typeof date !== 'string' || !DATE.test(date)) return { ok: false, error: 'Choose a pickup date' }
  if (typeof start !== 'string' || !HHMM.test(start)) return { ok: false, error: 'Choose a pickup time' }
  const { date: today, minutes } = klNow(now)
  if (date < today || date >= addDays(today, s.daysAhead)) return { ok: false, error: 'That pickup date is not available. Choose another.' }
  if (s.closedDates.includes(date)) return { ok: false, error: 'The shop is closed on that date. Choose another day.' }
  const slot = slotsForDate(s, date).find((x) => x.start === start)
  if (!slot) return { ok: false, error: 'That pickup time is not available. Choose another.' }
  if (date === today && toMinutes(start) < minutes + s.bufferMinutes - graceMinutes) {
    return { ok: false, error: 'That pickup time is too soon now. Choose a later one.' }
  }
  return { ok: true, slot }
}

/** "Daily: 6:30 AM - 1:00 PM" from the morning session (the shop's hours). */
export function openingHoursFrom(s: PickupSettings): { opensAt: string; closesAt: string; openingHours: string } {
  const opensAt = formatClock(s.morning.start)
  const closesAt = formatClock(s.morning.end)
  return { opensAt, closesAt, openingHours: `Daily: ${opensAt} - ${closesAt}` }
}

/** "Wed, 24 Dec 2026 · 6:30 – 7:00 AM" for messages and order pages. */
export function pickupText(date: string | null, start: string | null, end?: string | null): string {
  if (!date) return 'To be arranged'
  if (!start || !HHMM.test(start)) return longDate(date)
  return `${longDate(date)} · ${end && HHMM.test(end) ? slotLabel(start, end) : formatClock(start)}`
}
