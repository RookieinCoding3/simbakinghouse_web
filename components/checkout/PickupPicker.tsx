'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils/cn'
import { addDays, dayLabel, dayPart, formatClock, DAY_PARTS, type CalendarDay, type DayPart } from '@/lib/pickup'

const heading = 'block text-sm font-medium text-ink mb-2'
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
  const day = days.find((d) => d.date === date)
  const slots = day?.slots ?? []
  const parts = DAY_PARTS.map((p) => ({ ...p, slots: slots.filter((s) => dayPart(s.start) === p.id) })).filter((p) => p.slots.length)
  const usable = parts.filter((p) => p.slots.some((s) => s.open))
  const part = usable.find((p) => p.id === picked) ?? usable[0]
  const chosen = slots.find((s) => s.start === slot && s.open)

  return (
    <div className="space-y-5">
      <div>
        <span className={heading}>Which day?</span>
        <div className="-mx-4 px-4 overflow-x-auto no-scrollbar">
          <div className="flex gap-2 w-max" role="radiogroup" aria-label="Pickup day">
            {days.map((d) => {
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
                  className={cn('w-[76px] h-[84px] rounded-xl border flex flex-col items-center justify-center gap-0.5', date === d.date ? chosenStyle : open ? openStyle : offStyle)}
                  data-testid={open ? 'pickup-day' : 'pickup-day-off'}
                >
                  <span className="text-xs">{top}</span>
                  <span className="text-xl font-semibold leading-none">{fmt({ day: 'numeric' })}</span>
                  <span className="text-[11px]">{open ? fmt({ month: 'short' }) : d.slots.length ? 'Ended' : 'Closed'}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {part && (
        <div>
          <span className={heading}>What time?</span>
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
                    className={cn('min-h-[56px] rounded-xl border px-1 text-sm font-medium leading-tight', part.id === p.id ? 'border-ink bg-sand text-ink' : open ? openStyle : offStyle)}
                    data-testid="pickup-part"
                  >
                    {p.name}
                    <span className="block text-[11px] font-normal text-muted">{open ? `from ${formatClock(p.slots[0].start)}` : 'Passed'}</span>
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

      <p className={cn('text-sm', chosen ? 'text-[#1F5E3B] font-medium' : 'text-muted')} aria-live="polite" data-testid="pickup-chosen">
        {chosen ? `✓ Pickup ${dayLabel(chosen.date, today)}, ${chosen.label}` : 'Pick a time to continue.'}
      </p>
    </div>
  )
}
