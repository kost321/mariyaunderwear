/**
 * Stock rules shared by the product page, the catalog filter and the order API.
 * A size is orderable only when a positive stock is entered: an empty field counts
 * as "not in stock" (the size is crossed out), so nothing sells without a known stock.
 */
type SizeStock = { stock?: number | null }

export const isSizeAvailable = (size: SizeStock): boolean =>
  typeof size.stock === 'number' && size.stock > 0

/** At least one size is available; a product without sizes has nothing entered, so it is not in stock. */
export const isProductInStock = (sizes: SizeStock[] | null | undefined): boolean =>
  (sizes ?? []).some(isSizeAvailable)

/** Order of sizes (catalog filter, product page after an import); the rest (e.g. 75B) come after, alphabetically */
export const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL', '7XL']

/** "M/L" → ["M", "L"]; Cyrillic "М" → Latin. */
export function sizeTokens(value: string): string[] {
  return value
    .replace(/М/g, 'M')
    .split('/')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
}

/** Bra size, band + cup: 70A, 75B, 80DD (the cup may be typed in Cyrillic). Not 2XL or 46. */
export const isBraSize = (token: string): boolean => /^\d{2,3}\s?[A-ZА-Я]{1,2}$/.test(token)

const sizeRank = (value: string) => {
  const i = SIZE_ORDER.indexOf(sizeTokens(value)[0] ?? '')
  return i === -1 ? SIZE_ORDER.length : i
}

/** XS, S, M/L, L, XL… then the rest (70B, 75A…) in natural order. */
export const compareSizes = (a: string, b: string): number =>
  sizeRank(a) - sizeRank(b) || a.localeCompare(b, 'uk', { numeric: true })
