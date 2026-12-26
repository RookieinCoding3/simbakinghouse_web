'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils/cn'
import { addDays, dayLabel, dayPart, DAY_PARTS, type CalendarDay, type DayPart } from '@/lib/pickup'

/** Two rows of four on a phone; the rest behind "More dates". */
const FIRST_DAYS = 8
const chosenStyle = 'border-ink bg-ink text-paper'
const openStyle = 'border-line bg-white text-ink hover:border-ink'
const offStyle = 'border-transparent bg-sand/50 text-muted cursor-not-allowed'

/**
 * Day → part of the day → time, a few choices at a time. What can't be
 * booked (closed days, times already past) stays visible but greyed out, so
 * it's clear why it can't be picked.
 */
export default function PickupPicker({ days, today, date, slot, onDate, onSlot }: {
  days: CalendarDay[]
  today: string
  date: string | null
  slot: string | null
  onDate: (date: string) => void
  onSlot: (start: string) => void
}) {
  const [picked, setPicked] = useState<DayPart | null>(null)
  const [allDays, setAllDays] = useState(false)
  const shown = allDays || days.findIndex((d) => d.date === date) >= FIRST_DAYS ? days : days.slice(0, FIRST_DAYS)
  const day = days.find((d) => d.date === date)
  const slots = day?.slots ?? []
  const parts = DAY_PARTS.map((p) => ({ ...p, slots: slots.filter((s) => dayPart(s.start) === p.id) })).filter((p) => p.slots.length)
  const usable = parts.filter((p) => p.slots.some((s) => s.open))
  const part = usable.find((p) => p.id === picked) ?? usable[0]
  const chosen = slots.find((s) => s.start === slot && s.open)

  return (
    <div className="space-y-5">
      <div>
        <div>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Pickup day">
            {shown.map((d) => {
              const open = d.slots.some((s) => s.open)
              const at = new Date(`${d.date}T00:00:00Z`)
              const fmt = (o: Intl.DateTimeFormatOptions) => at.toLocaleDateString('en-MY', { ...o, timeZone: 'UTC' })
              const top = d.date === today ? 'Today' : d.date === addDays(today, 1) ? 'Tomorrow' : fmt({ weekday: 'short' })
              return (
                <button
                  key={d.date}
                  type="button"
                  role="radio"
                  aria-checked={date === d.date}
                  aria-label={`${dayLabel(d.date, today)}, ${fmt({ day: 'numeric', month: 'long' })}${open ? '' : ', not available'}`}
                  disabled={!open}
                  onClick={() => onDate(d.date)}
                  className={cn('h-[80px] min-w-0 rounded-xl border flex flex-col items-center justify-center gap-0.5', date === d.date ? chosenStyle : open ? openStyle : offStyle)}
                  data-testid={open ? 'pickup-day' : 'pickup-day-off'}
                >
                  <span className="text-[13px]">{top}</span>
                  <span className="text-xl font-semibold leading-none">{fmt({ day: 'numeric' })}</span>
                  <span className="text-[13px]">{open ? fmt({ month: 'short' }) : d.slots.length ? 'Ended' : 'Closed'}</span>
                </button>
              )
            })}
          </div>
          {shown.length < days.length && (
            <button type="button" onClick={() => setAllDays(true)} className="mt-1 min-h-[44px] text-sm text-ink underline underline-offset-4" data-testid="pickup-more-days">
              More dates
            </button>
          )}
        </div>
      </div>

      {part && (
        <div>
          {parts.length > 1 && (
            <div className="grid gap-2 mb-3" style={{ gridTemplateColumns: `repeat(${Math.min(parts.length, 4)}, minmax(0, 1fr))` }} role="group" aria-label="Part of the day">
              {parts.map((p) => {
                const open = p.slots.some((s) => s.open)
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={part.id === p.id}
                    disabled={!open}
                    onClick={() => setPicked(p.id)}
                    className={cn('min-h-[48px] rounded-xl border px-1 text-sm font-medium leading-tight', part.id === p.id ? 'border-ink bg-sand text-ink' : open ? openStyle : offStyle)}
                    data-testid="pickup-part"
                  >
                    {p.name}
                    {!open && <span className="block text-[13px] font-normal text-muted">Passed</span>}
                  </button>
                )
              })}
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Pickup time">
            {part.slots.map((s) => (
              <button
                key={s.start}
                type="button"
                role="radio"
                aria-checked={slot === s.start}
                aria-label={s.open ? s.label : `${s.label}, no longer available`}
                disabled={!s.open}
                onClick={() => onSlot(s.start)}
                className={cn('min-h-[48px] rounded-xl border text-sm', slot === s.start && s.open ? chosenStyle : s.open ? openStyle : cn(offStyle, 'line-through'))}
                data-testid={s.open ? 'pickup-slot' : 'pickup-slot-off'}
                data-start={s.start}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className={cn('text-sm text-[#1F5E3B] font-medium', !chosen && 'sr-only')} aria-live="polite" data-testid="pickup-chosen">
        {chosen ? `✓ Pickup ${dayLabel(chosen.date, today)}, ${chosen.label}` : ''}
      </p>
    </div>
  )
}
