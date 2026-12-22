// Single source of truth for Sim Baking House's base URL, contact details and
// opening hours. Update here only — every page/component/metadata block should
// import from this file rather than hardcoding these values.

export const SITE_URL = 'https://www.simbakinghouse.com.my'

export const CONTACT_PHONE_NUMBER = '60128664836'
export const CONTACT_PHONE_DISPLAY = '+60 12-866 4836'
export const CONTACT_PHONE_E164 = `+${CONTACT_PHONE_NUMBER}`
export const CONTACT_EMAIL = 'simbakinghouse25@gmail.com'

// The shop has no landline: this number is WhatsApp-only, so there is
// deliberately no tel: link.
export const CONTACT_WHATSAPP_URL = `https://wa.me/${CONTACT_PHONE_NUMBER}`
export const CONTACT_MAILTO_URL = `mailto:${CONTACT_EMAIL}`

export const SHOP_OPENS_AT = '6:30 AM'
export const SHOP_CLOSES_AT = '1:00 PM'
export const OPENING_HOURS = `Daily: ${SHOP_OPENS_AT} - ${SHOP_CLOSES_AT}`

export const absoluteUrl = (path = '/') => `${SITE_URL}${path}`

// The shop's returns policy, word for word everywhere it appears (footer,
// product drawer, checkout, Terms of Sale).
export const NO_REFUNDS_TITLE = 'No Returns / No Refunds'
export const NO_REFUNDS_TEXT = 'No Returns / No Refunds: All goods sold are non-returnable and non-refundable.'

export const SHOP_ADDRESS = 'Tingkat Sungai Ara 1, Sungai Ara, 11900 Bayan Lepas, Pulau Pinang'
export const SHOP_MAPS_URL =
  'https://www.google.com/maps/place/SIM+BAKING+HOUSE/@5.3236612,100.2703337,17z/data=!3m1!4b1!4m6!3m5!1s0x304ac1d3e299a5e3:0x858a5f78c301745b!8m2!3d5.3236612!4d100.2703337!16s%2Fg%2F11lm0kjz9b'
