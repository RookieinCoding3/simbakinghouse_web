import { ImageResponse } from 'next/og'
import { readFile } from 'fs/promises'
import path from 'path'

// The link preview for WhatsApp, iMessage and social posts: porcelain,
// the logo, one serif line. Product pages use the product photo instead.
export const alt = 'Sim Baking House, baking supplies in Sungai Ara, Bayan Lepas, Penang'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function OpengraphImage() {
  const [serif, logo] = await Promise.all([
    readFile(path.join(process.cwd(), 'app/(site)/_brand/InstrumentSerif-Regular.ttf')),
    readFile(path.join(process.cwd(), 'public/brand/logo-lockup-lg.png')),
  ])
  const logoSrc = `data:image/png;base64,${logo.toString('base64')}`
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#FBF9F5', padding: '72px 80px' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} width={344} height={120} alt="" />
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontFamily: 'Instrument Serif', fontSize: 104, lineHeight: 1, letterSpacing: '-0.025em', color: '#231712' }}>Bake better at home.</div>
          <div style={{ marginTop: 28, fontSize: 30, color: '#6E625B' }}>Baking supplies in Sungai Ara, Bayan Lepas, Penang</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: 'Instrument Serif', data: serif, style: 'normal', weight: 400 }] },
  )
}
