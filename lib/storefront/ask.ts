// "Ask on WhatsApp": the message is already written, so Sim sees at once
// what it is about. The customer only adds the question at the end.
import type { Product } from '@/types/product'
import { SITE_URL } from '@/lib/site'
import { packLabel } from '@/lib/productView'
import { productPath } from './paths'

export function waLink(number: string, text?: string): string {
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

const link = (p: Product) => `${SITE_URL}${productPath(p)}`

/** `size` = the size picked on the page, when there are several. */
export function askProduct(p: Product, size?: string): string {
  const pack = size || (/^\d+ sizes$|^1 pc$/.test(packLabel(p)) ? '' : packLabel(p))
  const named = pack && !p.name.toLowerCase().includes(pack.toLowerCase()) ? `${p.name} (${pack})` : p.name
  return `Hi Sim, I'm looking at ${named}.\n${link(p)}\n\nMy question: `
}
export const askSoldOut = (p: Product) => `Hi Sim, ${p.name} is sold out on the website.\n${link(p)}\n\nWhen will it be back?`
export const askBigger = (p: Product) => `Hi Sim, I'd like a bigger pack of ${p.name}.\n${link(p)}\n\nHow much I need: `
export const askMissing = (search: string) => `Hi Sim, I can't find "${search}" on the website. Do you have it?`
export const askOrder = (orderId: string, pickup: string) => `Hi Sim, about my order ${orderId}.${pickup ? `\nPickup: ${pickup}` : ''}\n\nMy question: `
export const ASK_LOST_ORDER = "Hi Sim, I can't find my order on the website.\n\nMy name: \nPhone number I used: "
export const ASK_BAKING = 'Hi Sim, I want to bake: \n\nMy question: '
