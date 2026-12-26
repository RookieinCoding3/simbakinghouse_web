// A video file of a QR code on a counter, for Chromium's pretend camera
// (--use-file-for-fake-video-capture). The code is small and off-centre, so
// a scanner that only reads the middle would miss it.
import fs from 'fs'
import QRCode from 'qrcode'

export function qrVideo(path, text, { width = 1280, height = 720, size = 260, x = 390, y = 60 } = {}) {
  const { modules } = QRCode.create(text)
  const cells = modules.size + 8 // quiet zone
  const luma = Buffer.alloc(width * height, 120)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const r = Math.floor((py * cells) / size) - 4
      const c = Math.floor((px * cells) / size) - 4
      const dark = r >= 0 && c >= 0 && r < modules.size && c < modules.size && modules.get(r, c)
      luma[(y + py) * width + x + px] = dark ? 40 : 215
    }
  }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), luma, Buffer.alloc((width * height) / 2, 128)])
  fs.writeFileSync(path, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420\n`), frame, frame, frame]))
}

export const cameraArgs = (path) => ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path}`]
