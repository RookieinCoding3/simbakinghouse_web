// An aisle in the shop's list, shared by /products and /category pages. The
// chosen one is underlined on a phone; on a laptop it sits on a soft band
// that reaches past the text, so the words still line up with the search box.
export const AISLE = 'relative inline-flex h-11 items-center whitespace-nowrap text-[15px] underline decoration-1 underline-offset-8 transition-colors lg:-mx-3 lg:rounded-md lg:px-3 lg:no-underline'
export const AISLE_ON = 'text-espresso decoration-espresso lg:bg-studio'
export const AISLE_OFF = 'text-stone decoration-transparent hover:text-espresso'
