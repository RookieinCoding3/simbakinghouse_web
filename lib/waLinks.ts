/** A wa.me chat link to a customer, for the admin's "Chat on WhatsApp"
 *  (Sim typing her own message from her phone, not an automated one). */
export function buildAdminWhatsAppLink(customerPhone: string, message?: string): string {
  return `https://wa.me/${customerPhone}${message ? `?text=${encodeURIComponent(message)}` : ''}`
}
