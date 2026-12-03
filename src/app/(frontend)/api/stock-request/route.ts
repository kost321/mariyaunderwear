import { NextRequest, NextResponse } from 'next/server'
import { hasLocale } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { getPayload } from '@/lib/payload'
import { createRateLimiter } from '@/lib/rateLimit'
import { reportFailure } from '@/lib/sentry'
import { normalizeUaPhone } from '@/lib/phone'
import { isProductInStock, isSizeAvailable } from '@/lib/stock'
import { routing } from '@/i18n/routing'

// A shopper waits for one or two sizes at a time; a little room for typos in the number
const isRateLimited = createRateLimiter(10, 10 * 60 * 1000)

/**
 * "Повідомити про наявність" from the product page: { productId, size, phone, locale }. `size` is a sold-out
 * size of the product, or null for "any size" (only while the whole colour card is sold out). Saved to
 * stock-requests; the SMS is sent when the size is back (Products afterChange → lib/stockNotify).
 * Asking twice for the same thing does not add a second request.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {}
  let parsed = true
  try {
    body = await req.json()
  } catch {
    parsed = false
  }
  const locale = hasLocale(routing.locales, body?.locale) ? body.locale : routing.defaultLocale
  const t = await getTranslations({ locale, namespace: 'Api' })
  const tNotify = await getTranslations({ locale, namespace: 'StockNotify' })
  const tPhone = await getTranslations({ locale, namespace: 'Phone' })
  const BAD_REQUEST = () => NextResponse.json({ error: t('invalid') }, { status: 400 })

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: t('tooMany') }, { status: 429 })
  }
  if (!parsed) return BAD_REQUEST()

  // Hidden field: people never see it, bots fill every input. Pretend it worked.
  if (typeof body?.website === 'string' && body.website.trim()) {
    return NextResponse.json({ success: true })
  }

  const productId = body?.productId
  const size = body?.size === null || body?.size === '' ? null : body?.size
  if (typeof productId !== 'number' || !Number.isInteger(productId) || (size !== null && typeof size !== 'string')) {
    return BAD_REQUEST()
  }
  const phone = typeof body?.phone === 'string' ? normalizeUaPhone(body.phone) : null
  if (!phone) return NextResponse.json({ error: tPhone('invalid') }, { status: 400 })

  const payload = await getPayload()
  const product = await payload.findByID({ collection: 'products', id: productId, depth: 0 }).catch(() => null)
  if (!product || !product.active) return BAD_REQUEST()

  const sizes = product.sizes ?? []
  if (size !== null) {
    const row = sizes.find((s) => s.value === size)
    if (!row) return BAD_REQUEST()
    // Came back while the page was open: nothing to wait for
    if (isSizeAvailable(row)) return NextResponse.json({ error: tNotify('inStockNow') }, { status: 409 })
  } else if (isProductInStock(sizes)) {
    return NextResponse.json({ error: tNotify('inStockNow') }, { status: 409 })
  }

  try {
    const existing = await payload.find({
      collection: 'stock-requests',
      where: {
        and: [
          { product: { equals: product.id } },
          { phone: { equals: phone } },
          { status: { equals: 'waiting' } },
          size === null ? { or: [{ size: { exists: false } }, { size: { equals: '' } }] } : { size: { equals: size } },
        ],
      },
      limit: 1,
      depth: 0,
    })
    if (existing.docs.length === 0) {
      await payload.create({
        collection: 'stock-requests',
        data: { product: product.id, size, phone, locale, status: 'waiting' },
      })
    }
  } catch (err) {
    console.error('[stock-request] Не вдалося зберегти запит:', err)
    reportFailure('stock-request', err)
    return NextResponse.json({ error: tNotify('error') }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
