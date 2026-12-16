import type { Product, Promotion } from '@/payload-types'
import { isProductInStock } from '@/lib/stock'

/**
 * Discounts («Акції», collections/Promotions). The only place where a discounted price is calculated:
 * the storefront (lib/queries), the cart refresh (api/stock) and the order (api/order) all use `withDiscount`.
 *
 * products.price in the DB is always the regular price (the Torgsoft import overwrites it), so a discount
 * is applied on read and follows the latest regular price.
 */

/**
 * A product as the storefront sells it: `price` is what the shopper pays. `oldPrice` (the regular price)
 * and `discountPercent` are set only while a promotion applies and the product is in stock.
 */
export type ShopProduct = Product & { oldPrice?: number; discountPercent?: number }

type PromotionTerms = Pick<
  Promotion,
  'active' | 'percent' | 'startsAt' | 'endsAt' | 'appliesTo' | 'categories' | 'models' | 'products' | 'excludeProducts'
>
type Priced = Pick<Product, 'id' | 'price' | 'category' | 'model' | 'sizes'>

/** Calendar day in Ukraine, YYYY-MM-DD: promotions start and end at midnight in Kyiv, whatever the server's zone. */
export const kyivDay = (now = new Date()): string =>
  // en-CA formats a date as YYYY-MM-DD
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(now)

/** The admin's day picker stores the chosen day at 12:00 UTC, so the first ten characters are that day. */
export const dayOf = (date: string): string => date.slice(0, 10)

/** Whether the promotion applies on this day; both the first and the last day count. */
export function isRunning(p: Pick<PromotionTerms, 'active' | 'startsAt' | 'endsAt'>, today = kyivDay()): boolean {
  return Boolean(p.active) && dayOf(p.startsAt) <= today && (!p.endsAt || today <= dayOf(p.endsAt))
}

/** A relationship is an id or the populated document, depending on the query's depth. */
const idOf = (ref: unknown): string | null =>
  ref == null ? null : String(typeof ref === 'object' ? (ref as { id: unknown }).id : ref)

const includes = (refs: unknown[] | null | undefined, ref: unknown): boolean => {
  const id = idOf(ref)
  return id !== null && (refs ?? []).some((r) => idOf(r) === id)
}

function covers(p: PromotionTerms, product: Priced): boolean {
  if (includes(p.excludeProducts, product.id)) return false
  if (p.appliesTo === 'all') return true
  return (
    includes(p.products, product.id) || includes(p.categories, product.category) || includes(p.models, product.model)
  )
}

/**
 * The product with its current price. `promotions` are the running ones (lib/promotions). Promotions do not
 * add up: the largest percent wins. Prices are whole hryvnias. A sold-out product keeps its regular price (the
 * discount returns with the stock), so a query with `select` must include `sizes`.
 */
export function withDiscount<T extends Priced>(
  product: T,
  promotions: PromotionTerms[],
): T & { oldPrice?: number; discountPercent?: number } {
  if (!isProductInStock(product.sizes)) return product
  const percent = Math.max(0, ...promotions.filter((p) => covers(p, product)).map((p) => p.percent))
  const price = Math.round((product.price * (100 - percent)) / 100)
  // A discount rounded away on a tiny price is no discount
  if (price >= product.price) return product
  return { ...product, price, oldPrice: product.price, discountPercent: percent }
}
