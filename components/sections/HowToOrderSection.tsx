const STEPS = [
  { title: 'Pick items', body: 'Add what you need to the cart and choose a pickup time.' },
  { title: 'Pay via DuitNow QR on site', body: 'Scan the QR with your banking app and upload the receipt. No WhatsApp needed.' },
  { title: 'Collect at the shop', body: 'We message you when it’s ready. Show your pickup QR at the counter.' },
]

export default function HowToOrderSection() {
  return (
    <section className="border-y border-line bg-paper" aria-labelledby="howto-title" data-testid="how-to-order">
      <div className="max-w-[1400px] mx-auto px-5 lg:px-12 py-8 md:py-12">
        <h2 id="howto-title" className="text-xs uppercase tracking-[0.22em] font-semibold text-ink mb-4">
          How to order
        </h2>
        <ol className="grid md:grid-cols-3 gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3 items-start bg-sand/50 border border-line p-4">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-ink text-paper flex items-center justify-center font-heading text-base" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3 className="text-sm font-semibold text-ink">{s.title}</h3>
                <p className="text-sm text-ink/70 leading-snug">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
