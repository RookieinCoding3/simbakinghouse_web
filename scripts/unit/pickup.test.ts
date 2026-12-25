// Pickup slots (lib/pickup.ts): what the checkout offers and what the
// order API accepts. All times are Malaysian (UTC+8).
import { DEFAULT_PICKUP, availableDays, checkSlot, readPickupSettings, slotsForDate, slotLabel, sessionSlots, addDays, type PickupSettings, calendarDays, dayPart } from '../../lib/pickup'
import { test, eq, ok, done } from './harness'

/** An instant at a Malaysian wall-clock time. */
const kl = (date: string, hhmm: string) => Date.parse(`${date}T${hhmm}:00+08:00`)
const D = '2026-12-22'
const s = (over: Partial<PickupSettings> = {}): PickupSettings => ({ ...DEFAULT_PICKUP, ...over })

test('morning 6:30 AM – 1:00 PM in 30-minute slots: 13 slots, last 12:30 – 1:00 PM', () => {
  const slots = slotsForDate(s(), D)
  eq(slots.length, 13)
  eq(slots[0].label, '6:30 – 7:00 AM')
  eq(slots[11].label, '12:00 – 12:30 PM')
  eq(slots[12].label, '12:30 – 1:00 PM')
  eq(slotLabel('11:30', '12:00'), '11:30 AM – 12:00 PM')
})

test('afternoon is off by default, on only for the dates Sim picks', () => {
  ok(!slotsForDate(s(), D).some((x) => x.session === 'afternoon'), 'afternoon shown by default')
  const on = slotsForDate(s({ afternoonDates: [D] }), D).filter((x) => x.session === 'afternoon')
  eq(on.map((x) => x.start), ['15:00', '15:30', '16:00', '16:30', '17:00'])
  ok(!slotsForDate(s({ afternoonDates: [D] }), addDays(D, 1)).some((x) => x.session === 'afternoon'), 'leaks to next day')
  ok(slotsForDate(s({ afternoon: { ...DEFAULT_PICKUP.afternoon, everyDay: true } }), D).some((x) => x.session === 'afternoon'), 'every day')
})

test('same day: only slots at least 60 minutes away', () => {
  const days = availableDays(s(), kl(D, '09:10'))
  eq(days[0].date, D)
  eq(days[0].slots[0].start, '10:30')
})

test('after the last eligible slot today, the first day offered is tomorrow', () => {
  const days = availableDays(s(), kl(D, '12:00'))
  eq(days[0].date, addDays(D, 1))
  eq(days[0].slots[0].start, '06:30')
})

test('afternoon on today: after the morning, today still offers the afternoon', () => {
  const days = availableDays(s({ afternoonDates: [D] }), kl(D, '12:30'))
  eq(days[0].date, D)
  eq(days[0].slots[0].start, '15:00')
})

test('closed dates are skipped entirely', () => {
  const days = availableDays(s({ closedDates: [addDays(D, 1)] }), kl(D, '13:30'))
  eq(days[0].date, addDays(D, 2))
})

test('switched-off slots and buffer changes', () => {
  ok(!slotsForDate(s({ disabledSlots: ['06:30'] }), D).some((x) => x.start === '06:30'), 'disabled slot offered')
  eq(availableDays(s({ bufferMinutes: 0 }), kl(D, '10:00'))[0].slots[0].start, '10:00')
  eq(availableDays(s({ bufferMinutes: 120 }), kl(D, '10:00'))[0].slots[0].start, '12:00')
})

test('interval 60: only whole slots that fit inside the session', () => {
  eq(sessionSlots({ start: '06:30', end: '13:00', everyDay: true }, 60).map((x) => x.start), ['06:30', '07:30', '08:30', '09:30', '10:30', '11:30'])
})

test('server check refuses closed, switched-off, out-of-hours, past and too-soon slots', () => {
  const now = kl(D, '09:00')
  ok(checkSlot(s(), D, '10:00', now).ok, '10:00 refused')
  ok(!checkSlot(s(), D, '09:30', now).ok, 'inside the buffer accepted')
  ok(!checkSlot(s(), addDays(D, -1), '10:00', now).ok, 'yesterday accepted')
  ok(!checkSlot(s(), D, '14:00', now).ok, 'outside hours accepted')
  ok(!checkSlot(s(), D, '15:00', now).ok, 'afternoon (off) accepted')
  ok(!checkSlot(s(), D, '10:15', now).ok, 'not a slot boundary accepted')
  ok(!checkSlot(s({ closedDates: [addDays(D, 1)] }), addDays(D, 1), '10:00', now).ok, 'closed date accepted')
  ok(!checkSlot(s({ disabledSlots: ['10:00'] }), D, '10:00', now).ok, 'switched-off slot accepted')
  ok(!checkSlot(s(), addDays(D, 30), '10:00', now).ok, 'too far ahead accepted')
  ok(!checkSlot(s(), 'garbage', '10:00', now).ok, 'bad date accepted')
  // Picked while offered, submitted a few minutes later: still fine.
  ok(checkSlot(s(), D, '10:00', kl(D, '09:10')).ok, 'grace')
})

test('reading settings: defaults, bad values, and hours saved before slots existed', () => {
  eq(readPickupSettings(undefined), DEFAULT_PICKUP)
  const r = readPickupSettings({ intervalMinutes: 7, bufferMinutes: -5, morning: { start: '13:00', end: '06:30' }, closedDates: ['2026-12-25', 'x'] })
  eq(r.intervalMinutes, 30)
  eq(r.bufferMinutes, 60)
  eq(r.morning, DEFAULT_PICKUP.morning)
  eq(r.closedDates, ['2026-12-25'])
  eq(readPickupSettings(undefined, { opensAt: '7:00 AM', closesAt: '12:00 PM' }).morning, { start: '07:00', end: '12:00', everyDay: true })
})

test('calendar keeps closed days and past times, marked as not bookable, and agrees with availableDays', () => {
  const now = kl(D, '09:10')
  const set = s({ closedDates: [addDays(D, 1)] })
  const cal = calendarDays(set, now)
  eq(cal.length, set.daysAhead)
  eq(cal[0].slots.filter((x) => !x.open).map((x) => x.start), ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00'])
  eq(cal[1].slots.length, 0)
  eq(cal.map((d) => d.slots.filter((x) => x.open).map((x) => x.start)).filter((x) => x.length), availableDays(set, now).map((d) => d.slots.map((x) => x.start)))
  eq(['06:30', '09:00', '11:00', '15:00'].map(dayPart), ['early', 'late', 'midday', 'afternoon'])
})

done()
