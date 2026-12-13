import { notFound } from 'next/navigation'
import type { Locale } from '@/i18n/routing'
import { redirect } from '@/i18n/navigation'
import { getPayload } from '@/lib/payload'

/**
 * /ua/p/123: the short product address in the "back in stock" SMS (lib/stockNotify), where every character
 * counts. Sends the shopper on to the product page in the same language; a deleted or hidden product is a 404.
 */
export default async function ShortProductLink({ params }: { params: Promise<{ locale: Locale; id: string }> }) {
  const { locale, id } = await params
  const productId = Number(id)
  if (!Number.isInteger(productId) || productId <= 0) notFound()

  const payload = await getPayload()
  const product = await payload
    .findByID({ collection: 'products', id: productId, depth: 0, select: { slug: true, active: true } })
    .catch(() => null)
  if (!product?.slug || !product.active) notFound()

  redirect({ href: `/product/${product.slug}`, locale })
}

export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false } }
