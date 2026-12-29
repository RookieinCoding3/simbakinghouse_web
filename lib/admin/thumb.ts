/** A small, cached copy of a product photo for admin lists. The originals
 *  are up to 270 KB each and Storage tells the browser not to keep them. */
export function thumb(url: string, width: 96 | 128 | 256 = 128): string {
  return url.startsWith('https://firebasestorage.googleapis.com/') ? `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=75` : url
}
