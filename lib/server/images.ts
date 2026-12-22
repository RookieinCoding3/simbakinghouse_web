/** Image type from the file's first bytes (never trust the declared type). */
export function sniffImage(buf: Buffer): { ext: 'jpg' | 'png' | 'webp'; contentType: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', contentType: 'image/jpeg' }
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', contentType: 'image/png' }
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { ext: 'webp', contentType: 'image/webp' }
  return null
}

/** Streams a private Storage file as an HTTP response body. */
export async function storageFileResponse(file: import('@google-cloud/storage').File, opts: { download?: string } = {}): Promise<Response> {
  const [[meta], [bytes]] = await Promise.all([file.getMetadata(), file.download()])
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': String(meta.contentType || 'application/octet-stream'),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(opts.download && { 'Content-Disposition': `attachment; filename="${opts.download}"` }),
    },
  })
}
