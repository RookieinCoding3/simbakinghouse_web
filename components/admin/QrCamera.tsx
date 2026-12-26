'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { darkButton } from './ui'

const READ_EVERY_MS = 90
/** Big enough for a QR held at arm's length, small enough to read quickly. */
const READ_PX = 640
/** The same QR still in view after "Next customer" is not read again until
 *  it has been out of sight this long. */
const FORGET_MS = 1500

type Torch = MediaTrackCapabilities & { torch?: boolean }

/** What was read last, kept by the parent between two camera openings. */
export interface LastRead {
  text: string
  at: number
}

/**
 * The back camera in a square, reading QR codes anywhere in the picture
 * (jsQR, loaded only when opened). Calls onRead once per code.
 */
export default function QrCamera({ onRead, last }: { onRead: (text: string) => void; last: { current: LastRead } }) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [state, setState] = useState<'starting' | 'on' | 'failed'>('starting')
  const [attempt, setAttempt] = useState(0)
  const [hasTorch, setHasTorch] = useState(false)
  const [torch, setTorch] = useState(false)
  const read = useRef(onRead)
  read.current = onRead

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = () => stream.current?.getTracks().forEach((t) => t.stop())
    setState('starting')
    setHasTorch(false)
    setTorch(false)
    ;(async () => {
      try {
        const [{ default: jsQR }, media] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }),
        ])
        stream.current = media
        const v = video.current
        if (stopped || !v) return stop()
        v.srcObject = media
        await v.play()
        if (stopped) return stop()
        setState('on')
        const track = media.getVideoTracks()[0]
        setHasTorch((track.getCapabilities?.() as Torch | undefined)?.torch === true)

        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        let n = 0
        const look = () => {
          if (stopped) return
          // The square the person sees, not the parts cut off at the sides.
          const side = Math.min(v.videoWidth, v.videoHeight)
          if (side > 0 && v.readyState >= 2) {
            const px = Math.min(side, READ_PX)
            if (canvas.width !== px) canvas.width = canvas.height = px
            ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, px, px)
            const hit = jsQR(ctx.getImageData(0, 0, px, px).data, px, px, { inversionAttempts: n++ % 5 === 4 ? 'attemptBoth' : 'dontInvert' })
            if (hit?.data) {
              const now = Date.now()
              const again = hit.data === last.current.text && now - last.current.at < FORGET_MS
              last.current = { text: hit.data, at: now }
              if (!again) read.current(hit.data)
            }
          }
          if (!stopped) timer = setTimeout(look, READ_EVERY_MS)
        }
        look()
      } catch {
        stop()
        if (!stopped) setState('failed')
      }
    })()
    // Phones switch the camera off in the background: start it again.
    const back = () => {
      if (document.visibilityState === 'visible' && stream.current?.getVideoTracks()[0]?.readyState === 'ended') setAttempt((a) => a + 1)
    }
    document.addEventListener('visibilitychange', back)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      stop()
    }
  }, [attempt, last])

  const switchTorch = useCallback(async () => {
    try {
      await stream.current?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] })
      setTorch(!torch)
    } catch {
      setHasTorch(false)
    }
  }, [torch])

  const corner = 'absolute w-12 h-12 border-white'
  return (
    <div className="relative w-full aspect-square max-w-md mx-auto overflow-hidden rounded-2xl bg-ink" data-testid="scan-camera" data-state={state}>
      <video ref={video} muted playsInline className="absolute inset-0 h-full w-full object-cover" aria-label="Camera" />
      {state === 'on' && (
        <div className="pointer-events-none absolute inset-[9%]" aria-hidden="true">
          <span className={`${corner} left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl`} />
          <span className={`${corner} right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl`} />
          <span className={`${corner} left-0 bottom-0 border-l-4 border-b-4 rounded-bl-2xl`} />
          <span className={`${corner} right-0 bottom-0 border-r-4 border-b-4 rounded-br-2xl`} />
        </div>
      )}
      {state === 'starting' && <p className="absolute inset-0 flex items-center justify-center text-[15px] text-paper">Opening the camera…</p>}
      {state === 'failed' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-paper" role="alert">
          <p className="text-[15px]">The camera didn&apos;t open. Allow the camera for this site, or type the order code below.</p>
          <button type="button" onClick={() => setAttempt((a) => a + 1)} className={`${darkButton} !bg-paper !text-ink`}>
            Try again
          </button>
        </div>
      )}
      {state === 'on' && hasTorch && (
        <button
          type="button"
          onClick={switchTorch}
          aria-pressed={torch}
          className={`absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full px-5 min-h-[44px] text-sm font-semibold ${torch ? 'bg-white text-ink' : 'bg-ink/70 text-white'}`}
        >
          {torch ? 'Light off' : 'Light on'}
        </button>
      )}
    </div>
  )
}
