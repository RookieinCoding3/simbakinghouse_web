'use client'

import { useEffect, useMemo, useState } from 'react'
import { ref, getDownloadURL } from 'firebase/storage'
import { refreshShopSoon } from '@/lib/admin/refreshShop'
import { fetchShopSettings, saveShopSettings } from '@/lib/firebase/settings'
import { uploadDuitNowQr, storage } from '@/lib/firebase/storage'
import { normalizeMyPhone } from '@/lib/phone'
import { compressImage } from '@/lib/imageCompress'
import { cn } from '@/lib/utils/cn'
import {
  DEFAULT_PICKUP,
  INTERVAL_OPTIONS,
  addDays,
  availableDays,
  dayLabel,
  klNow,
  longDate,
  openingHoursFrom,
  sessionSlots,
  formatClock,
  toMinutes,
  type PickupSettings,
} from '@/lib/pickup'
import { darkButton, field as input, fieldLabel as label } from '@/components/admin/ui'

const card = 'bg-white border border-line rounded-2xl p-4 md:p-6 space-y-5'

export default function StoreSettingsPage() {
  const [loading, setLoading] = useState(true)
  const [pickup, setPickup] = useState<PickupSettings>(DEFAULT_PICKUP)
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [chilledEn, setChilledEn] = useState('')
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null)
  const [qrFile, setQrFile] = useState<File | null>(null)
  const [qrLocalUrl, setQrLocalUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [newAfternoon, setNewAfternoon] = useState('')
  const [newClosed, setNewClosed] = useState('')

  useEffect(() => {
    fetchShopSettings().then((s) => {
      setPickup(s.pickup)
      setWhatsappNumber(s.whatsappNumber)
      setChilledEn(s.chilledNoticeEn)
      setLoading(false)
      if (s.duitNowQrPath) getDownloadURL(ref(storage, s.duitNowQrPath)).then(setQrPreviewUrl).catch(() => {})
    })
  }, [])

  useEffect(() => {
    if (!qrFile) return setQrLocalUrl(null)
    const url = URL.createObjectURL(qrFile)
    setQrLocalUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [qrFile])

  const today = klNow(Date.now()).date
  const set = (patch: Partial<PickupSettings>) => {
    setSaved(false)
    setPickup((p) => ({ ...p, ...patch }))
  }
  const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v].sort())

  const problems = useMemo(() => {
    const out: string[] = []
    if (toMinutes(pickup.morning.end) <= toMinutes(pickup.morning.start)) out.push('Morning: the end must be after the start.')
    if (toMinutes(pickup.afternoon.end) <= toMinutes(pickup.afternoon.start)) out.push('Afternoon: the end must be after the start.')
    if (toMinutes(pickup.afternoon.start) < toMinutes(pickup.morning.end)) out.push('The afternoon must start after the morning ends.')
    return out
  }, [pickup])
  const preview = useMemo(() => (problems.length ? [] : availableDays(pickup).slice(0, 2)), [pickup, problems])
  const allSlots = useMemo(
    () => [
      ...sessionSlots(pickup.morning, pickup.intervalMinutes).map((s) => ({ ...s, session: 'Morning' })),
      ...sessionSlots(pickup.afternoon, pickup.intervalMinutes).map((s) => ({ ...s, session: 'Afternoon' })),
    ],
    [pickup],
  )

  const handleSave = async () => {
    setError(null)
    setSaved(false)
    const normalizedWhatsapp = normalizeMyPhone(whatsappNumber)
    if (!normalizedWhatsapp) return setError('Enter a valid Malaysian WhatsApp number')
    if (problems.length) return setError(problems[0])
    setSaving(true)
    try {
      let duitNowQrPath: string | undefined
      if (qrFile) {
        // Storage allows 2 MB here; a big screenshot is shrunk (a QR stays sharp).
        const upload = qrFile.size > 1_500_000 ? new File([await compressImage(qrFile, 1200, 0.92)], 'duitnow.jpg', { type: 'image/jpeg' }) : qrFile
        duitNowQrPath = await uploadDuitNowQr(upload)
      }
      const hours = openingHoursFrom(pickup)
      await saveShopSettings({
        pickup,
        shopOpensAt: hours.opensAt,
        shopClosesAt: hours.closesAt,
        openingHours: hours.openingHours,
        whatsappNumber: normalizedWhatsapp,
        chilledNoticeEn: chilledEn.trim(),
        ...(duitNowQrPath && { duitNowQrPath }),
      })
      if (qrFile && qrLocalUrl) {
        setQrPreviewUrl(qrLocalUrl)
        setQrFile(null)
      }
      setSaved(true)
      refreshShopSoon()
    } catch {
      setError('Could not save. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="text-sm text-muted">Loading…</p>

  return (
    <div className="max-w-3xl space-y-6 pb-24">
      <h1 className="font-heading text-ink text-2xl md:text-3xl">Store settings</h1>

      {/* DuitNow QR */}
      <section className={card} aria-labelledby="qr-title">
        <div>
          <h2 id="qr-title" className="text-base font-semibold text-ink">DuitNow QR</h2>
          <p className="text-sm text-muted">Customers scan this on their order page to pay. Saving a new one replaces it straight away.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          <div className="w-48 h-48 rounded-xl overflow-hidden border border-line bg-sand/40 flex items-center justify-center shrink-0" data-testid="qr-preview">
            {qrLocalUrl || qrPreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- admin-only preview of a private file / local pick
              <img src={qrLocalUrl ?? qrPreviewUrl!} alt="DuitNow QR preview" className="w-full h-full object-contain" />
            ) : (
              <span className="text-xs text-muted text-center px-3">No QR yet — customers can&apos;t pay online until you add one.</span>
            )}
          </div>
          <div className="space-y-2">
            <label htmlFor="qr" className={cn(darkButton, 'cursor-pointer')}>
              {qrPreviewUrl ? 'Replace QR image' : 'Upload QR image'}
            </label>
            <input id="qr" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setQrFile(e.target.files?.[0] ?? null)} data-testid="qr-input" />
            {qrFile && <p className="text-xs text-clay">New QR chosen: preview on the left. Tap Save to publish it.</p>}
            <p className="text-xs text-muted">Use the QR image from your bank&apos;s merchant app. It&apos;s kept private: only customers with an unpaid order see it.</p>
          </div>
        </div>
      </section>

      {/* Pickup slots */}
      <section className={card} aria-labelledby="slots-title">
        <div>
          <h2 id="slots-title" className="text-base font-semibold text-ink">Pickup times &amp; opening hours</h2>
          <p className="text-sm text-muted">Customers can only choose these slots. The morning session is also the shop&apos;s opening hours on the site.</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <SessionEditor title="Morning (every day)" session={pickup.morning} onChange={(morning) => set({ morning })} />
          <div className="space-y-3">
            <SessionEditor title="Afternoon" session={pickup.afternoon} onChange={(afternoon) => set({ afternoon })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={pickup.afternoon.everyDay} onChange={(e) => set({ afternoon: { ...pickup.afternoon, everyDay: e.target.checked } })} className="w-5 h-5" />
              On every day (otherwise only the dates below)
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="interval" className={label}>Slot length</label>
            <select id="interval" value={pickup.intervalMinutes} onChange={(e) => set({ intervalMinutes: Number(e.target.value) })} className={input}>
              {INTERVAL_OPTIONS.map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="buffer" className={label}>Same-day notice</label>
            <select id="buffer" value={pickup.bufferMinutes} onChange={(e) => set({ bufferMinutes: Number(e.target.value) })} className={input} data-testid="buffer">
              {[0, 30, 60, 90, 120, 180, 240].map((m) => (
                <option key={m} value={m}>{m === 0 ? 'None' : m < 60 ? `${m} min` : `${m / 60} h`}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ahead" className={label}>Days ahead</label>
            <select id="ahead" value={pickup.daysAhead} onChange={(e) => set({ daysAhead: Number(e.target.value) })} className={input}>
              {[3, 7, 14, 21, 30].map((d) => (
                <option key={d} value={d}>{d} days</option>
              ))}
            </select>
          </div>
        </div>

        {/* Per-date afternoon */}
        <div>
          <span className={label}>Afternoon pickup on these dates</span>
          <div className="flex flex-wrap gap-2 mb-2">
            {[today, addDays(today, 1)].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => set({ afternoonDates: toggleIn(pickup.afternoonDates, d) })}
                className={cn('px-4 min-h-[44px] rounded-xl border text-sm', pickup.afternoonDates.includes(d) ? 'bg-[#1F7A4D] border-[#1F7A4D] text-white' : 'border-line bg-white')}
                aria-pressed={pickup.afternoonDates.includes(d)}
                data-testid={d === today ? 'afternoon-today-chip' : undefined}
              >
                {pickup.afternoonDates.includes(d) ? '✓ ' : '+ '}
                {dayLabel(d, today)}
              </button>
            ))}
            <span className="flex gap-1">
              <input type="date" min={today} value={newAfternoon} onChange={(e) => setNewAfternoon(e.target.value)} className="border border-line rounded-xl px-3 min-h-[44px] text-base" aria-label="Add an afternoon date" />
              <button type="button" onClick={() => newAfternoon && (set({ afternoonDates: toggleIn(pickup.afternoonDates.filter((x) => x !== newAfternoon), newAfternoon) }), setNewAfternoon(''))} className="border border-ink rounded-xl px-4 min-h-[44px] text-sm font-semibold">
                Add
              </button>
            </span>
          </div>
          <DateChips dates={pickup.afternoonDates.filter((d) => d >= today && d !== today && d !== addDays(today, 1))} onRemove={(d) => set({ afternoonDates: pickup.afternoonDates.filter((x) => x !== d) })} />
        </div>

        {/* Slot switches */}
        <div>
          <span className={label}>Slots (tap to switch one off every day)</span>
          {(['Morning', 'Afternoon'] as const).map((session) => (
            <div key={session} className="mb-2">
              <p className="text-xs text-muted mb-1">{session}</p>
              <div className="flex flex-wrap gap-1.5">
                {allSlots
                  .filter((s) => s.session === session)
                  .map((s) => {
                    const off = pickup.disabledSlots.includes(s.start)
                    return (
                      <button
                        key={s.start}
                        type="button"
                        aria-pressed={!off}
                        onClick={() => set({ disabledSlots: toggleIn(pickup.disabledSlots, s.start) })}
                        className={cn('px-3 min-h-[40px] rounded-xl border text-[13px] tabular-nums', off ? 'border-line bg-sand text-ink/40 line-through' : 'border-ink bg-white text-ink')}
                        data-testid="slot-switch"
                      >
                        {formatClock(s.start)}
                      </button>
                    )
                  })}
              </div>
            </div>
          ))}
        </div>

        {/* Closed dates */}
        <div>
          <span className={label}>Closed dates (no pickups)</span>
          <div className="flex gap-1 mb-2">
            <input type="date" min={today} value={newClosed} onChange={(e) => setNewClosed(e.target.value)} className="border border-line rounded-xl px-3 min-h-[44px] text-base" aria-label="Add a closed date" data-testid="closed-date-input" />
            <button
              type="button"
              onClick={() => newClosed && (set({ closedDates: toggleIn(pickup.closedDates.filter((x) => x !== newClosed), newClosed) }), setNewClosed(''))}
              className="border border-ink rounded-xl px-4 min-h-[44px] text-sm font-semibold"
              data-testid="closed-date-add"
            >
              Add
            </button>
          </div>
          <DateChips dates={pickup.closedDates.filter((d) => d >= today)} onRemove={(d) => set({ closedDates: pickup.closedDates.filter((x) => x !== d) })} />
        </div>

        <div className="bg-sand/60 border border-line rounded-xl p-4 text-sm" data-testid="slots-preview">
          {problems.length ? (
            <p className="text-[#B42318]">{problems[0]}</p>
          ) : preview.length === 0 ? (
            <p className="text-[#B42318]">Customers can&apos;t choose any pickup time with these settings.</p>
          ) : (
            <p>
              Customers can choose next: <strong>{dayLabel(preview[0].date, today)}</strong> from <strong>{preview[0].slots[0].label}</strong> ({preview[0].slots.length} slots
              {preview[0].slots.some((s) => s.session === 'afternoon') ? ', incl. afternoon' : ''}).
            </p>
          )}
        </div>
      </section>

      {/* Contact + notices */}
      <section className={card} aria-labelledby="contact-title">
        <h2 id="contact-title" className="text-base font-semibold text-ink">Contact &amp; notices</h2>
        <div>
          <label htmlFor="whatsapp" className={label}>Shop WhatsApp number (for customer questions)</label>
          <input id="whatsapp" type="tel" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="012-345 6789" className={input} />
        </div>
        <div>
          <label htmlFor="chilled-en" className={label}>Chilled notice</label>
          <textarea id="chilled-en" rows={3} value={chilledEn} onChange={(e) => setChilledEn(e.target.value)} className={cn(input, 'resize-none')} />
          <p className="text-[13px] text-muted mt-1">Shown on products marked Chilled and in a cart that has one. Leave empty for the default text.</p>
        </div>
      </section>

      <div className="fixed bottom-16 md:bottom-0 inset-x-0 md:left-[220px] z-30 bg-paper/95 backdrop-blur border-t border-line px-4 py-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="max-w-3xl flex items-center gap-4">
          <button onClick={handleSave} disabled={saving} className={cn(darkButton, 'flex-1 md:flex-none md:px-12 min-h-[52px]')} data-testid="save-settings">
            {saving ? 'Saving…' : 'Save settings'}
          </button>
          {error && <p className="text-sm text-[#B42318]" role="alert">{error}</p>}
          {saved && !error && <p className="text-sm text-[#1F5E3B]" role="status">Saved. The shop uses it now.</p>}
        </div>
      </div>
    </div>
  )
}

function SessionEditor({ title, session, onChange }: { title: string; session: { start: string; end: string; everyDay: boolean }; onChange: (s: { start: string; end: string; everyDay: boolean }) => void }) {
  const id = title.split(' ')[0].toLowerCase()
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-ink mb-1">{title}</legend>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          From
          <input type="time" step={300} value={session.start} onChange={(e) => e.target.value && onChange({ ...session, start: e.target.value })} className={cn(input, 'mt-1')} data-testid={`${id}-start`} />
        </label>
        <label className="text-xs text-muted">
          To
          <input type="time" step={300} value={session.end} onChange={(e) => e.target.value && onChange({ ...session, end: e.target.value })} className={cn(input, 'mt-1')} data-testid={`${id}-end`} />
        </label>
      </div>
    </fieldset>
  )
}

function DateChips({ dates, onRemove }: { dates: string[]; onRemove: (d: string) => void }) {
  if (!dates.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {dates.map((d) => (
        <span key={d} className="inline-flex items-center gap-1 rounded-full bg-sand pl-3 pr-1.5 min-h-[36px] text-[13px]">
          {longDate(d)}
          <button type="button" onClick={() => onRemove(d)} aria-label={`Remove ${longDate(d)}`} className="w-6 h-6 text-ink/60 hover:text-ink">
            ✕
          </button>
        </span>
      ))}
    </div>
  )
}
