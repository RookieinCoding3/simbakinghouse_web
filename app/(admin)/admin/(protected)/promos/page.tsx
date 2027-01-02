'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAdminSession } from '@/lib/admin/AdminSession'
import { adminFetch, AdminApiError } from '@/lib/admin/api'
import { parseRMToSen, senToRMString, formatSen } from '@/lib/money'
import { cn } from '@/lib/utils/cn'
import { PageSkeleton, notifyAdminChanged } from '@/components/admin/AdminShell'
import { BADGE_COLORS, type BadgeColor, type PromoType, type SaleEventPromo } from '@/lib/promotions/types'
import { isLive, promoUnitPrice } from '@/lib/promotions/engine'
import { checkProfit, type ProfitLevel, type ProfitSize } from '@/lib/promotions/profit'
import { EXPIRY_ON, daysLeftText, daysUntil, plusDays, shortDay } from '@/lib/admin/expiry'

interface P {
  id: string
  name: string
  category: string
  price: number | null
}

const TEMPLATES: { type: PromoType; title: string; body: string }[] = [
  { type: 'PRODUCT_BADGE', title: 'Percent off', body: 'A lower price and a badge on the products you choose.' },
  { type: 'MIX_AND_MATCH', title: 'Mix & Match', body: 'Any 3 premixes for RM 25, for example.' },
  { type: 'SPEND_THRESHOLD', title: 'Spend & save', body: 'Spend RM 300, get RM 10 off, for example.' },
]

type State = 'live' | 'coming' | 'off' | 'ended'
const STATES: { key: State; title: string }[] = [
  { key: 'live', title: 'On now' },
  { key: 'coming', title: 'Coming up' },
  { key: 'off', title: 'Switched off' },
  { key: 'ended', title: 'Ended' },
]
function stateOf(p: SaleEventPromo, today: string): State {
  if (p.endDate && today > p.endDate) return 'ended'
  if (!p.active) return 'off'
  return isLive(p, today) ? 'live' : 'coming'
}
function datesText(p: SaleEventPromo, state: State, today: string): string {
  const { startDate: a, endDate: b } = p
  if (state === 'ended') return `Ended ${shortDay(b!)}`
  if (state === 'coming') return `Starts ${shortDay(a!)}${b ? `, ends ${shortDay(b)}` : ''}`
  if (state === 'live') return b ? (b === today ? 'Last day today' : `Ends ${shortDay(b)}, ${daysLeftText(daysUntil(b, today))}`) : 'No end date'
  return b ? `Until ${shortDay(b)}` : 'No end date'
}

const field = 'w-full bg-white border border-line rounded-lg py-3 px-4 text-base min-h-[48px] focus:outline-none focus:border-ink/50'
const label = 'block text-sm font-medium text-ink mb-1.5'
const klToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)

function blank(type: PromoType): SaleEventPromo {
  const id = `promo_${Date.now().toString(36)}`
  if (type === 'PRODUCT_BADGE') return { id, name: '', active: true, type, badgeConfig: { badgeTextEn: '', badgeTextZh: '', badgeColor: 'red', productIds: [] } }
  if (type === 'MIX_AND_MATCH') return { id, name: '', active: true, type, mixMatchConfig: { eligibleProductIds: [], requiredQty: 3, bundlePriceSen: 2500, promptTextEn: '', promptTextZh: '' } }
  return { id, name: '', active: true, type, thresholdConfig: { minSpendSen: 30000, discountSen: 1000, upsellThresholdSen: 22000 } }
}

function summary(p: SaleEventPromo, products: P[]): string {
  const names = (ids: string[]) => {
    const n = ids.map((id) => products.find((x) => x.id === id)?.name).filter(Boolean)
    return n.length > 2 ? `${n.slice(0, 2).join(', ')} +${n.length - 2}` : n.join(', ')
  }
  if (p.badgeConfig) return `"${p.badgeConfig.badgeTextEn}"${p.badgeConfig.discountPercent ? ` · ${p.badgeConfig.discountPercent}% off` : ''} · ${names(p.badgeConfig.productIds)}`
  if (p.mixMatchConfig) return `Any ${p.mixMatchConfig.requiredQty} for ${formatSen(p.mixMatchConfig.bundlePriceSen)} · ${names(p.mixMatchConfig.eligibleProductIds)}`
  if (p.thresholdConfig) return `Spend ${formatSen(p.thresholdConfig.minSpendSen)}, get ${formatSen(p.thresholdConfig.discountSen)} off`
  return ''
}

export default function PromosPage() {
  const { user } = useAdminSession()
  const [promos, setPromos] = useState<SaleEventPromo[] | null>(null)
  const [products, setProducts] = useState<P[]>([])
  const [sizes, setSizes] = useState<ProfitSize[]>([])
  const [editing, setEditing] = useState<SaleEventPromo | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const load = useCallback(() => {
    adminFetch<{ promos: SaleEventPromo[]; products: P[]; sizes: ProfitSize[] }>('/api/admin/promotions')
      .then((d) => {
        setPromos(d.promos)
        setProducts(d.products)
        setSizes(d.sizes)
      })
      .catch((e) => setError(e instanceof AdminApiError ? e.message : 'Could not load sale events.'))
  }, [])
  useEffect(() => {
    if (user) load()
  }, [user, load])

  const save = async (next: SaleEventPromo[], message: string) => {
    setSaving(true)
    setError(null)
    setSaved(null)
    try {
      const r = await adminFetch<{ promos: SaleEventPromo[] }>('/api/admin/promotions', { method: 'PUT', body: JSON.stringify({ promos: next }) })
      setPromos(r.promos)
      setSaved(message)
      notifyAdminChanged()
      return true
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : 'Could not save. Check your connection and try again.')
      return false
    } finally {
      setSaving(false)
    }
  }

  if (!promos) return error ? <p role="alert" className="text-sm text-[#B42318]">{error}</p> : <PageSkeleton />
  const today = klToday()

  if (editing) {
    return (
      <PromoEditor
        promo={editing}
        products={products}
        sizes={sizes}
        saving={saving}
        error={error}
        onCancel={() => {
          setEditing(null)
          setError(null)
        }}
        onSave={async (p) => {
          const exists = promos.some((x) => x.id === p.id)
          if (await save(exists ? promos.map((x) => (x.id === p.id ? p : x)) : [...promos, p], `Saved "${p.name}".`)) setEditing(null)
        }}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-ink text-2xl md:text-3xl">Sale events</h1>
        <p className="text-sm text-muted mt-1">Offers customers see in the shop. They start and stop by themselves on the dates you choose.</p>
      </div>

      {saved && <p className="text-sm text-[#1F5E3B]" role="status">{saved}</p>}
      {error && <p className="text-sm text-[#B42318]" role="alert">{error}</p>}

      {promos.length === 0 && <p className="text-[15px] text-muted bg-white border border-line rounded-2xl p-5">No sale events yet. Choose one below to start.</p>}
      <div className="space-y-6" data-testid="promo-list">
        {STATES.map(({ key, title }) => {
          const list = promos.filter((p) => stateOf(p, today) === key)
          if (list.length === 0) return null
          return (
            <section key={key} aria-labelledby={`promos-${key}`}>
              <h2 id={`promos-${key}`} className="mb-2 text-base font-semibold text-ink">
                {title} ({list.length})
              </h2>
              <ul className="bg-white border border-line rounded-2xl divide-y divide-line">
                {list.map((p) => (
                  <li key={p.id} className="p-4 flex flex-wrap items-center gap-x-4 gap-y-3" data-testid="promo-row">
                    <div className="flex-1 min-w-[60%] sm:min-w-0">
                      <p className={cn('text-[15px] font-semibold', key === 'ended' ? 'text-muted' : 'text-ink')}>{p.name}</p>
                      <p className="text-sm text-muted line-clamp-2">{summary(p, products)}</p>
                      <p className={cn('text-sm', key === 'live' ? 'text-[#1F5E3B] font-medium' : 'text-muted')}>{datesText(p, key, today)}</p>
                    </div>
                    {key !== 'ended' && (
                      <button
                        role="switch"
                        aria-checked={p.active}
                        aria-label={`${p.name}: ${p.active ? 'on' : 'off'}`}
                        disabled={saving}
                        onClick={() => save(promos.map((x) => (x.id === p.id ? { ...x, active: !x.active } : x)), `${p.name} is ${p.active ? 'off' : 'on'}.`)}
                        className={cn('relative w-14 h-8 rounded-full transition-colors flex-shrink-0', p.active ? 'bg-[#1F7A4D]' : 'bg-line')}
                        data-testid="promo-toggle"
                      >
                        <span className={cn('absolute top-1 w-6 h-6 rounded-full bg-white shadow transition-all', p.active ? 'left-7' : 'left-1')} />
                      </button>
                    )}
                    <div className="flex w-full sm:w-auto gap-2">
                      {key === 'ended' ? (
                        <button
                          onClick={() => setEditing({ ...p, id: `promo_${Date.now().toString(36)}`, active: true, startDate: today, endDate: plusDays(today, 6) })}
                          className="flex-1 sm:flex-none bg-ink text-paper rounded-xl px-4 min-h-[48px] text-sm font-semibold"
                          data-testid="promo-again"
                        >
                          Run again
                        </button>
                      ) : (
                        <button onClick={() => setEditing(p)} className="flex-1 sm:flex-none border border-ink rounded-xl px-4 min-h-[48px] text-sm font-semibold">
                          Edit
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (window.confirm(`Delete "${p.name}"?`)) save(promos.filter((x) => x.id !== p.id), `Deleted "${p.name}".`)
                        }}
                        className="rounded-xl px-4 min-h-[48px] text-sm text-[#B42318]"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>

      <section aria-labelledby="tpl-title" className="space-y-3">
        <h2 id="tpl-title" className="text-base font-semibold text-ink">Start a new sale</h2>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {TEMPLATES.map((t) => (
            <button key={t.type} onClick={() => setEditing(blank(t.type))} className="text-left bg-white border border-line rounded-2xl p-5 hover:border-ink min-h-[104px]" data-testid={`template-${t.type}`}>
              <span className="block text-[15px] font-semibold text-ink">{t.title}</span>
              <span className="block mt-1 text-sm text-muted">{t.body}</span>
            </button>
          ))}
          {EXPIRY_ON && <Link href="/admin/expiry" prefetch={false} className="bg-white border border-line rounded-2xl p-5 hover:border-ink min-h-[104px]" data-testid="template-expiry">
            <span className="block text-[15px] font-semibold text-ink">Clear stock near its date</span>
            <span className="block mt-1 text-sm text-muted">See what expires soon and put it on offer in two taps.</span>
          </Link>}
        </div>
      </section>
    </div>
  )
}

function ProductPicker({ products, value, onChange, testId, percent }: { percent?: number; products: P[]; value: string[]; onChange: (ids: string[]) => void; testId: string }) {
  const [q, setQ] = useState('')
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? products.filter((p) => `${p.name} ${p.category}`.toLowerCase().includes(s)) : products
  }, [products, q])
  return (
    <div data-testid={testId}>
      <input className={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search products (${value.length} chosen)`} aria-label="Search products" />
      <ul className="mt-2 max-h-64 overflow-y-auto border border-line rounded-lg divide-y divide-line bg-white">
        {shown.map((p) => (
          <li key={p.id}>
            <label className="flex items-center gap-3 px-4 min-h-[48px] text-sm cursor-pointer hover:bg-sand">
              <input type="checkbox" checked={value.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))} />
              <span className="flex-1">{p.name}</span>
              {p.price !== null && (
                <span className="text-sm text-muted tabular-nums whitespace-nowrap">
                  {percent && value.includes(p.id) ? (
                    <>
                      <span className="line-through">{formatSen(Math.round(p.price * 100))}</span> <strong className="text-ink">{formatSen(promoUnitPrice(Math.round(p.price * 100), percent))}</strong>
                    </>
                  ) : (
                    formatSen(Math.round(p.price * 100))
                  )}
                </span>
              )}
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

const PROFIT_LOOK: Record<ProfitLevel, { title: string; box: string; text: string }> = {
  ok: { title: 'This offer still makes money', box: 'bg-white border-line', text: 'text-[#1F5E3B]' },
  thin: { title: 'This gives away more than a third of the profit', box: 'bg-white border-[#B54708]', text: 'text-[#B54708]' },
  loss: { title: 'This loses money', box: 'bg-white border-[#B42318]', text: 'text-[#B42318]' },
}

/** Warns while editing; never stops Sim from saving (clearing old stock can be worth a loss). */
function ProfitPanel({ promo, sizes }: { promo: SaleEventPromo; sizes: ProfitSize[] }) {
  const check = checkProfit(promo, sizes)
  const chosen = promo.badgeConfig?.discountPercent ? promo.badgeConfig.productIds : promo.mixMatchConfig?.eligibleProductIds
  if (!check) {
    const wanted = promo.thresholdConfig ? sizes.length > 0 && sizes.every((s) => s.costSen === null) : !!chosen?.length && sizes.some((s) => chosen.includes(s.productId)) && !sizes.some((s) => chosen.includes(s.productId) && s.costSen !== null)
    return wanted ? <p className="text-sm text-muted bg-white border border-line rounded-2xl p-4" data-testid="profit-check">Profit not checked: no cost entered for these products. Add the cost when you receive stock.</p> : null
  }
  const look = PROFIT_LOOK[check.level]
  const more = check.missingCost.length
  return (
    <div role="status" className={cn('border rounded-2xl p-4 space-y-1', look.box)} data-testid="profit-check" data-level={check.level}>
      <p className={cn('text-[15px] font-semibold', look.text)}>{look.title}</p>
      <p className="text-sm text-ink">{promo.thresholdConfig ? check.subject : `Lowest case: ${check.subject}`}</p>
      <p className="text-sm text-ink tabular-nums">
        Profit {formatSen(check.normalSen)} → <strong>{formatSen(check.afterSen)}</strong>
        {check.normalSen > 0 && check.givenAway > 0 && ` (${Math.round(check.givenAway * 100)}% given away)`}
      </p>
      {more > 0 && <p className="text-sm text-muted">Not checked, no cost entered: {check.missingCost.slice(0, 3).join(', ')}{more > 3 ? ` +${more - 3}` : ''}</p>}
      <p className="text-sm text-muted">Other sales running at the same time are not counted.</p>
    </div>
  )
}

function PromoEditor({ promo, products, sizes, saving, error, onCancel, onSave }: {
  promo: SaleEventPromo
  products: P[]
  sizes: ProfitSize[]
  saving: boolean
  error: string | null
  onCancel: () => void
  onSave: (p: SaleEventPromo) => void
}) {
  const [p, setP] = useState<SaleEventPromo>(promo)
  const [local, setLocal] = useState<string | null>(null)
  const [money, setMoney] = useState(() => ({
    bundle: p.mixMatchConfig ? senToRMString(p.mixMatchConfig.bundlePriceSen) : '',
    min: p.thresholdConfig ? senToRMString(p.thresholdConfig.minSpendSen) : '',
    off: p.thresholdConfig ? senToRMString(p.thresholdConfig.discountSen) : '',
    upsell: p.thresholdConfig ? senToRMString(p.thresholdConfig.upsellThresholdSen) : '',
  }))

  const submit = () => {
    setLocal(null)
    const out: SaleEventPromo = { ...p }
    if (out.mixMatchConfig) {
      const b = parseRMToSen(money.bundle)
      if (b === null) return setLocal('Enter the bundle price like 25.00')
      out.mixMatchConfig = { ...out.mixMatchConfig, bundlePriceSen: b }
    }
    if (out.thresholdConfig) {
      const min = parseRMToSen(money.min)
      const off = parseRMToSen(money.off)
      const up = money.upsell.trim() ? parseRMToSen(money.upsell) : 0
      if (min === null || off === null || up === null) return setLocal('Enter amounts like 300.00')
      out.thresholdConfig = { minSpendSen: min, discountSen: off, upsellThresholdSen: up }
    }
    onSave(out)
  }

  const t = TEMPLATES.find((x) => x.type === p.type)!
  // The amounts are still text while typing: read them as they stand.
  const draft: SaleEventPromo = {
    ...p,
    ...(p.mixMatchConfig && { mixMatchConfig: { ...p.mixMatchConfig, bundlePriceSen: parseRMToSen(money.bundle) ?? 0 } }),
    ...(p.thresholdConfig && { thresholdConfig: { ...p.thresholdConfig, minSpendSen: parseRMToSen(money.min) ?? 0, discountSen: parseRMToSen(money.off) ?? 0 } }),
  }
  return (
    <div className="space-y-5 max-w-2xl" data-testid="promo-editor">
      <button onClick={onCancel} className="text-sm underline underline-offset-4 text-ink min-h-[44px]">Back to sale events</button>
      <h1 className="font-heading text-ink text-2xl md:text-3xl">{t.title}</h1>

      <div>
        <label htmlFor="promo-name" className={label}>Sale name</label>
        <input id="promo-name" className={field} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="e.g. Butter Clearance" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="promo-start" className={label}>Starts (optional)</label>
          <input id="promo-start" type="date" className={field} value={p.startDate ?? ''} onChange={(e) => setP({ ...p, startDate: e.target.value || undefined })} />
        </div>
        <div>
          <label htmlFor="promo-end" className={label}>Ends (optional)</label>
          <input id="promo-end" type="date" className={field} value={p.endDate ?? ''} onChange={(e) => setP({ ...p, endDate: e.target.value || undefined })} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="How long">
        {([['3 days', 3], ['1 week', 7], ['2 weeks', 14], ['1 month', 30]] as const).map(([text, n]) => {
          const start = p.startDate ?? klToday()
          const on = p.endDate === plusDays(start, n - 1)
          return (
            <button key={n} type="button" aria-pressed={on} onClick={() => setP({ ...p, startDate: start, endDate: plusDays(start, n - 1) })} className={cn('px-4 min-h-[44px] rounded-full text-sm border', on ? 'bg-ink text-paper border-ink' : 'bg-white border-line text-ink')}>
              {text}
            </button>
          )
        })}
        <button type="button" aria-pressed={!p.endDate} onClick={() => setP({ ...p, endDate: undefined })} className={cn('px-4 min-h-[44px] rounded-full text-sm border', !p.endDate ? 'bg-ink text-paper border-ink' : 'bg-white border-line text-ink')}>
          No end
        </button>
      </div>

      {p.badgeConfig && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="badge-en" className={label}>Badge text</label>
              <input id="badge-en" className={field} value={p.badgeConfig.badgeTextEn} onChange={(e) => setP({ ...p, badgeConfig: { ...p.badgeConfig!, badgeTextEn: e.target.value } })} placeholder="CLEARANCE" maxLength={24} />
            </div>
            <div>
              <label htmlFor="badge-zh" className={label}>Badge text (中文)</label>
              <input id="badge-zh" className={field} value={p.badgeConfig.badgeTextZh ?? ''} onChange={(e) => setP({ ...p, badgeConfig: { ...p.badgeConfig!, badgeTextZh: e.target.value } })} placeholder="清仓特价" maxLength={24} />
            </div>
          </div>
          <fieldset>
            <legend className={label}>Badge colour</legend>
            <div className="flex gap-2 flex-wrap">
              {(Object.keys(BADGE_COLORS) as BadgeColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={p.badgeConfig!.badgeColor === c}
                  onClick={() => setP({ ...p, badgeConfig: { ...p.badgeConfig!, badgeColor: c } })}
                  className={cn('px-4 min-h-[44px] rounded-lg text-xs font-semibold border-2', p.badgeConfig!.badgeColor === c ? 'border-ink' : 'border-transparent')}
                  style={{ background: BADGE_COLORS[c].bg, color: BADGE_COLORS[c].fg }}
                >
                  {p.badgeConfig!.badgeTextEn || BADGE_COLORS[c].label}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="badge-pct" className={label}>% off (optional, 1–90)</label>
            <input id="badge-pct" className={field} inputMode="numeric" value={p.badgeConfig.discountPercent ?? ''} onChange={(e) => setP({ ...p, badgeConfig: { ...p.badgeConfig!, discountPercent: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : undefined } })} placeholder="Leave empty for a badge only" />
          </div>
          <div>
            <span className={label}>Products</span>
            <ProductPicker products={products} value={p.badgeConfig.productIds} onChange={(ids) => setP({ ...p, badgeConfig: { ...p.badgeConfig!, productIds: ids } })} testId="badge-products" percent={p.badgeConfig.discountPercent} />
          </div>
        </>
      )}

      {p.mixMatchConfig && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mm-qty" className={label}>Pick how many</label>
              <input id="mm-qty" className={field} inputMode="numeric" value={p.mixMatchConfig.requiredQty} onChange={(e) => setP({ ...p, mixMatchConfig: { ...p.mixMatchConfig!, requiredQty: Number(e.target.value.replace(/\D/g, '')) || 0 } })} />
            </div>
            <div>
              <label htmlFor="mm-price" className={label}>For (RM)</label>
              <input id="mm-price" className={field} inputMode="decimal" value={money.bundle} onChange={(e) => setMoney({ ...money, bundle: e.target.value })} />
            </div>
          </div>
          <div>
            <span className={label}>Products in the pool</span>
            <ProductPicker products={products} value={p.mixMatchConfig.eligibleProductIds} onChange={(ids) => setP({ ...p, mixMatchConfig: { ...p.mixMatchConfig!, eligibleProductIds: ids } })} testId="mm-products" />
          </div>
          <div>
            <label htmlFor="mm-en" className={label}>Cart message (optional; {'{remaining}'} = items still needed)</label>
            <input id="mm-en" className={field} value={p.mixMatchConfig.promptTextEn} onChange={(e) => setP({ ...p, mixMatchConfig: { ...p.mixMatchConfig!, promptTextEn: e.target.value } })} placeholder={`Add {remaining} more item(s) to get ${p.mixMatchConfig.requiredQty} for RM${money.bundle || '…'}!`} />
          </div>
          <div>
            <label htmlFor="mm-zh" className={label}>Cart message (中文, optional)</label>
            <input id="mm-zh" className={field} value={p.mixMatchConfig.promptTextZh} onChange={(e) => setP({ ...p, mixMatchConfig: { ...p.mixMatchConfig!, promptTextZh: e.target.value } })} placeholder={`再加 {remaining} 件，${p.mixMatchConfig.requiredQty} 件只要 RM${money.bundle || '…'}！`} />
          </div>
        </>
      )}

      {p.thresholdConfig && (
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label htmlFor="th-min" className={label}>Spend (RM)</label>
            <input id="th-min" className={field} inputMode="decimal" value={money.min} onChange={(e) => setMoney({ ...money, min: e.target.value })} />
          </div>
          <div>
            <label htmlFor="th-off" className={label}>Get off (RM)</label>
            <input id="th-off" className={field} inputMode="decimal" value={money.off} onChange={(e) => setMoney({ ...money, off: e.target.value })} />
          </div>
          <div>
            <label htmlFor="th-up" className={label}>&quot;Almost there&quot; from (RM)</label>
            <input id="th-up" className={field} inputMode="decimal" value={money.upsell} onChange={(e) => setMoney({ ...money, upsell: e.target.value })} />
          </div>
        </div>
      )}

      <ProfitPanel promo={draft} sizes={sizes} />

      <label className="flex items-center gap-3 text-sm min-h-[44px]">
        <input type="checkbox" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} />
        On (live during its dates)
      </label>

      {(local || error) && <p role="alert" className="text-sm text-[#B42318]">{local || error}</p>}
      <div className="flex gap-3">
        <button onClick={submit} disabled={saving} className="flex-1 bg-ink text-paper rounded-lg min-h-[56px] text-base font-semibold disabled:opacity-50">
          {saving ? 'Saving…' : 'Save sale'}
        </button>
        <button onClick={onCancel} className="px-6 border border-line rounded-lg min-h-[56px] text-sm">Cancel</button>
      </div>
    </div>
  )
}
