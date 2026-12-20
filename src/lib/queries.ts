import 'server-only'

import { cache } from 'react'
import type { Where } from 'payload'
import { getPayload } from './payload'
import type { Product, Category, Material, Promotion, Review } from '@/payload-types'
import { sortByColor } from '@/lib/colors'
import type { Locale } from '@/i18n/routing'
import { productLocales } from '@/lib/seo'
import { isProductInStock } from '@/lib/stock'
import { withDiscount, type ShopProduct } from '@/lib/pricing'
import { findRunningPromotions } from '@/lib/promotions'

/**
 * Data access layer. All product/category queries go through these
 * functions, so the frontend does not know Payload details and the filtering rules
 * (for example, only active) live in one place.
 *
 * Language: localized fields (title, color, descriptions, alt, material names) are returned
 * in `locale`; if a translation is empty, Ukrainian is used (fallbackLocale).
 *
 * Prices: products come out as ShopProduct (lib/pricing): `price` is the current price with the promotions
 * applied, `oldPrice` the regular one while there is a discount.
 *
 * Functions called from several places of one page (layout, generateMetadata, the page) are wrapped in
 * React `cache`: within one request they hit the DB once. Nothing is cached between requests.
 */

const FALLBACK_LOCALE = 'uk' satisfies Locale

/** Promotions that apply today. */
const getRunningPromotions = cache(async (): Promise<Promotion[]> => {
  try {
    return await findRunningPromotions(await getPayload())
  } catch (err) {
    // The promotions table is not created yet (a build before the migration): regular prices, not a crash.
    // An order never takes this path (api/order).
    console.error('[promotions] Не вдалося прочитати акції, показуємо звичайні ціни:', err)
    return []
  }
})

/**
 * A product for the storefront: the price with the promotions applied (lib/pricing), without the fields only the
 * admin may see. The local API ignores field access, so the wholesale price comes back too, and these products are
 * passed to client components, whose props are written into the page HTML. Every product this file returns to a
 * page goes through here.
 */
function toShopProduct(product: Product, promotions: Promotion[]): ShopProduct {
  const shown: Product = { ...product }
  delete shown.wholesalePrice
  return withDiscount(shown, promotions)
}

/** Get the list of active products (for the catalog). */
export async function getProducts(options: {
  locale: Locale
  categorySlug?: string
  /** Search by title (case-insensitive). */
  q?: string
  /** Only products ticked «Бестселер» in the admin. */
  bestseller?: boolean
  /** Only products on promotion now («Знижки»); sold-out ones have no discount (lib/pricing). */
  discounted?: boolean
  limit?: number
}): Promise<ShopProduct[]> {
  const payload = await getPayload()
  const promotions = await getRunningPromotions()
  if (options.discounted && !promotions.length) return []

  // Base filter: active products only.
  const where: Where = {
    active: { equals: true },
  }

  // Optional filtering by category via its slug.
  if (options.categorySlug) {
    where['category.slug'] = { equals: options.categorySlug }
  }

  const q = options.q?.trim()
  if (q) {
    // The title is searched in the site language and in Ukrainian: a filter on a localized field
    // looks only at that language's column (no fallback), so an untranslated product would be
    // missed on /pl and /en, and a shopper may type the Ukrainian name anyway.
    if (options.locale === FALLBACK_LOCALE) {
      where.title = { like: q }
    } else {
      const ukMatches = await payload.find({
        collection: 'products',
        where: { active: { equals: true }, title: { like: q } },
        locale: FALLBACK_LOCALE,
        select: {},
        limit: 1000,
        depth: 0,
        pagination: false,
      })
      where.or = [{ title: { like: q } }, { id: { in: ukMatches.docs.map((d) => d.id) } }]
    }
  }

  if (options.bestseller) {
    where.bestseller = { equals: true }
  }

  const limit = options.limit ?? 100
  const result = await payload.find({
    collection: 'products',
    where,
    // Whether a product is discounted is known only after the prices are calculated, so `limit` is applied then
    limit: options.discounted ? 1000 : limit,
    sort: '-createdAt',
    locale: options.locale,
    fallbackLocale: FALLBACK_LOCALE,
    // depth: 2 pulls related media and category in as objects,
    // not just their ids.
    depth: 2,
  })

  // Every product (including every color of a model) is shown in the catalog
  // as a separate tile. The color link only works on the product page
  // through the switcher (getColorVariants).
  const products = result.docs.map((p) => toShopProduct(p, promotions))
  return options.discounted ? products.filter((p) => p.oldPrice).slice(0, limit) : products
}

/**
 * Whether any active product is ticked «Бестселер». Until the owner ticks one,
 * the header hides the «Бестселери» link, so it never leads to an empty page.
 */
export const hasBestsellers = cache(async (): Promise<boolean> => {
  const payload = await getPayload()
  const { totalDocs } = await payload.count({
    collection: 'products',
    where: { active: { equals: true }, bestseller: { equals: true } },
  })
  return totalDocs > 0
})

/**
 * Whether any active product in stock is on promotion now. Without one the catalog hides «Знижки».
 */
export const hasDiscounts = cache(async (): Promise<boolean> => {
  const promotions = await getRunningPromotions()
  if (!promotions.length) return false
  const payload = await getPayload()
  const { docs } = await payload.find({
    collection: 'products',
    where: { active: { equals: true } },
    select: { price: true, category: true, model: true, sizes: true },
    depth: 0,
    pagination: false,
  })
  return docs.some((p) => withDiscount(p, promotions).oldPrice)
})

/** Get one product by slug (for the product page). */
export const getProductBySlug = cache(async (slug: string, locale: Locale): Promise<ShopProduct | null> => {
  const payload = await getPayload()

  const result = await payload.find({
    collection: 'products',
    where: {
      slug: { equals: slug },
      active: { equals: true },
    },
    limit: 1,
    depth: 2,
    locale,
    fallbackLocale: FALLBACK_LOCALE,
  })

  const product = result.docs[0]
  if (!product) return null
  const promotions = await getRunningPromotions()
  return toShopProduct(
    {
      ...product,
      // The «Схожі товари» cards show prices too
      relatedProducts: product.relatedProducts?.map((r) => (typeof r === 'object' ? toShopProduct(r, promotions) : r)),
    },
    promotions,
  )
})

/**
 * An inactive product whose page still opens by its link, as «Знято з продажу» (Products `showWhenInactive`):
 * no price, no buying, not in the catalog, search or sitemap. null: no such product, an active one
 * (getProductBySlug), or one whose page is switched off.
 */
export const getDiscontinuedProduct = cache(async (slug: string, locale: Locale): Promise<ShopProduct | null> => {
  const payload = await getPayload()
  const result = await payload.find({
    collection: 'products',
    where: {
      slug: { equals: slug },
      active: { not_equals: true },
      // Rows saved before the field existed have it empty: shown, like the default
      showWhenInactive: { not_equals: false },
    },
    limit: 1,
    depth: 2,
    locale,
    fallbackLocale: FALLBACK_LOCALE,
  })

  const product = result.docs[0]
  if (!product) return null
  const promotions = await getRunningPromotions()
  return toShopProduct(
    {
      ...product,
      relatedProducts: product.relatedProducts?.map((r) => (typeof r === 'object' ? toShopProduct(r, promotions) : r)),
    },
    // Its own price is not shown, so no discount either
    [],
  )
})

/**
 * For the address of a switched-off colour: the slug of another active colour of the same model,
 * one that is in stock if possible. null: no such product, no model, or no active colours left.
 */
export async function getReplacementSlug(slug: string, locale: Locale): Promise<string | null> {
  const payload = await getPayload()
  const { docs } = await payload.find({
    collection: 'products',
    where: { slug: { equals: slug }, active: { not_equals: true } },
    limit: 1,
    depth: 0,
  })
  const model = docs[0]?.model
  if (!model) return null

  const colors = await getColorVariants(typeof model === 'object' ? model.id : model, locale)
  return (colors.find((p) => isProductInStock(p.sizes)) ?? colors[0])?.slug ?? null
}

/** Languages the product is translated into (lib/seo productLocales): for canonical and hreflang. */
export const getProductLocales = cache(async (slug: string): Promise<Locale[]> => {
  const payload = await getPayload()
  const result = await payload.find({
    collection: 'products',
    where: { slug: { equals: slug }, active: { equals: true } },
    limit: 1,
    depth: 0,
    // Every language's own value, without the Ukrainian fallback
    locale: 'all',
    select: { title: true },
  })
  return productLocales(result.docs[0]?.title)
})

/**
 * All cards of one model (color variants).
 * Each color is a standalone product with its own slug; they are linked by the `model` field
 * (a relationship to the product-models collection).
 * Returned in the site-wide colour order (lib/colors).
 */
export async function getColorVariants(
  modelId: number | string,
  locale: Locale,
): Promise<ShopProduct[]> {
  if (!modelId) return []

  const payload = await getPayload()

  const result = await payload.find({
    collection: 'products',
    where: {
      model: { equals: modelId },
      active: { equals: true },
    },
    limit: 20,
    sort: 'createdAt',
    depth: 1,
    locale,
    fallbackLocale: FALLBACK_LOCALE,
  })

  const promotions = await getRunningPromotions()
  return sortByColor(result.docs.map((p) => toShopProduct(p, promotions)), (p) => p.colorName)
}

/** Get all categories (for the menu/filter). */
export async function getCategories(locale: Locale): Promise<Category[]> {
  const payload = await getPayload()

  const result = await payload.find({
    collection: 'categories',
    limit: 100,
    sort: 'title',
    depth: 1,
    locale,
    fallbackLocale: FALLBACK_LOCALE,
  })

  return result.docs
}

/**
 * Categories that have at least one active product (menu, catalog chips, sitemap):
 * an empty category leads to a "0 товарів" page. A category appears by itself once
 * an active product is added to it.
 */
export const getNonEmptyCategories = cache(async (locale: Locale): Promise<Category[]> => {
  const payload = await getPayload()
  const [categories, products] = await Promise.all([
    getCategories(locale),
    payload.find({
      collection: 'products',
      where: { active: { equals: true } },
      select: { category: true },
      limit: 5000,
      depth: 0,
      pagination: false,
    }),
  ])
  const used = new Set(
    products.docs.map((p) => String(typeof p.category === 'object' && p.category ? p.category.id : p.category)),
  )
  return categories.filter((c) => used.has(String(c.id)))
})

/** Materials marked "show on home" (fabric block on the home page). */
export async function getHomeMaterials(locale: Locale): Promise<Material[]> {
  try {
    const payload = await getPayload()
    const result = await payload.find({
      collection: 'materials',
      where: { showOnHome: { equals: true } },
      sort: 'sortOrder',
      limit: 20,
      depth: 1,
      locale,
      fallbackLocale: FALLBACK_LOCALE,
    })
    return result.docs
  } catch {
    // The materials table is not created yet (before the migration); fall back to placeholders.
    return []
  }
}

/** Global "Delivery and payment" text (the Settings global). */
export async function getDeliveryPaymentHtml(): Promise<string | null> {
  try {
    const payload = await getPayload()
    const settings = await payload.findGlobal({ slug: 'settings' })
    return settings?.deliveryPaymentHtml ?? null
  } catch {
    // The settings table is not created yet (e.g. a build before the migration); do not crash the page.
    return null
  }
}

/**
 * Published reviews of a product and all its colour cards (one model = one set of reviews), newest first.
 */
export async function getProductReviews(locale: Locale, productIds: (number | string)[]): Promise<Review[]> {
  if (productIds.length === 0) return []
  try {
    const payload = await getPayload()
    const result = await payload.find({
      collection: 'reviews',
      where: { status: { equals: 'approved' }, product: { in: productIds } },
      sort: '-createdAt',
      limit: 200,
      depth: 1,
      locale,
      fallbackLocale: FALLBACK_LOCALE,
      // As a visitor: only published reviews, whatever the caller passes
      overrideAccess: false,
    })
    return result.docs
  } catch {
    // The reviews table is not created yet (before the migration)
    return []
  }
}

/**
 * Reviews for the home page block: only published ones ticked «Показувати на головній». No fallback to
 * the latest: the owner expects an unticked review to stay off the home page.
 */
export async function getHomeReviews(locale: Locale): Promise<Review[]> {
  try {
    const payload = await getPayload()
    const result = await payload.find({
      collection: 'reviews',
      where: { status: { equals: 'approved' }, showOnHome: { equals: true } },
      sort: '-createdAt',
      limit: 12,
      // depth 2: the card footer shows the product's first photo
      depth: 2,
      // The product title and colour on the card, in the page language
      locale,
      fallbackLocale: FALLBACK_LOCALE,
      overrideAccess: false,
    })
    return result.docs
  } catch {
    return []
  }
}
