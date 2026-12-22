import { SHOP_ADDRESS, SHOP_MAPS_URL } from '@/lib/site'
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon'

/** Where to collect, and how to ask a question. */
export default function VisitSection({ openingHours, whatsappNumber }: { openingHours: string; whatsappNumber: string }) {
  return (
    <section className="border-t border-line bg-sand/40" data-testid="visit">
      <div className="max-w-[1400px] mx-auto px-5 lg:px-12 py-8 md:py-12 grid md:grid-cols-2 gap-4 md:gap-10 items-start">
        <div className="space-y-1">
          <h2 className="text-xs uppercase tracking-[0.22em] font-semibold text-ink mb-2">Collect at the shop</h2>
          <p className="text-sm text-ink">{SHOP_ADDRESS}</p>
          <p className="text-sm text-muted">{openingHours}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <a href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer" className="flex-1 inline-flex items-center justify-center border border-ink text-ink min-h-[48px] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-paper">
            Directions
          </a>
          <a
            href={`https://wa.me/${whatsappNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-2 bg-[#1F7A4D] hover:bg-[#186640] text-white min-h-[48px] text-xs font-semibold uppercase tracking-[0.16em]"
          >
            <WhatsAppIcon className="w-4 h-4" />
            Questions? WhatsApp
          </a>
        </div>
      </div>
    </section>
  )
}
