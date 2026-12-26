// The admin's few shared looks, so every page has the same buttons, boxes
// and fields. (Focus rings come from globals.css.)
const button = 'inline-flex items-center justify-center rounded-xl px-5 min-h-[48px] text-[15px] font-semibold text-center transition-colors disabled:opacity-50'
/** The next step of an order. */
export const goButton = `${button} bg-[#1F7A4D] hover:bg-[#186640] text-white`
export const darkButton = `${button} bg-ink hover:bg-ink/85 text-paper`
export const lineButton = `${button} border border-ink/25 hover:border-ink bg-white text-ink`
export const dangerButton = `${button} bg-[#B42318] hover:bg-[#912018] text-white`
export const card = 'bg-white border border-line rounded-2xl'
export const field = 'w-full bg-white border border-line rounded-xl min-h-[48px] py-3 px-4 text-base'
export const fieldLabel = 'block text-sm font-medium text-ink mb-1.5'
export const chip = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap'
