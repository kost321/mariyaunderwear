import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from '@/lib/payload'
import { createRateLimiter } from '@/lib/rateLimit'
import { withDiscount } from '@/lib/pricing'
import { findRunningPromotions } from '@/lib/promotions'
import type { CartPrices } from '@/types/shop'

// Called once per cart page view; generous, but not an open door to the whole catalogue
const isRateLimited = createRateLimiter(60, 60 * 1000)

/** stock: productId → size → units in stock. A product that is missing (deleted, hidden) cannot be ordered. */
export type StockResponse = { stock: Record<string, Record<string, number>>; prices: CartPrices }

/**
 * GET /api/stock?ids=1,2,3 — current stock of the sizes and current prices of the products in the cart.
 * The cart keeps a snapshot from the moment of adding, which goes stale (sold out, restocked, carts saved
 * before the snapshot existed, a promotion started or ended); this refreshes it so "+" stops at what can
 * really be ordered and the total is the one the order will have.
 * Same rule as lib/stock: an empty stock field counts as 0.
 */
export async function GET(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: 'Забагато запитів' }, { status: 429 })
  }

  const ids = [
    ...new Set(
      (req.nextUrl.searchParams.get('ids') ?? '')
        .split(',')
        .filter(Boolean)
        .map(Number),
    ),
  ]
  if (ids.length === 0 || ids.length > 50 || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
    return NextResponse.json({ error: 'Невірні дані' }, { status: 400 })
  }

  const payload = await getPayload()
  const [found, promotions] = await Promise.all([
    payload.find({
      collection: 'products',
      where: { id: { in: ids }, active: { equals: true } },
      limit: ids.length,
      depth: 0,
      pagination: false,
      select: { sizes: true, price: true, category: true, model: true },
    }),
    findRunningPromotions(payload),
  ])

  const stock: StockResponse['stock'] = {}
  const prices: CartPrices = {}
  for (const p of found.docs) {
    stock[String(p.id)] = Object.fromEntries(
      (p.sizes ?? []).map((s) => [s.value, typeof s.stock === 'number' && s.stock > 0 ? s.stock : 0]),
    )
    const { price, oldPrice } = withDiscount(p, promotions)
    prices[String(p.id)] = { price, oldPrice }
  }
  return NextResponse.json<StockResponse>({ stock, prices }, { headers: { 'Cache-Control': 'no-store' } })
}
