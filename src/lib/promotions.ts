import type { Payload } from 'payload'
import type { Promotion } from '@/payload-types'
import { isRunning } from '@/lib/pricing'

/**
 * Promotions that apply today, for `withDiscount` (lib/pricing). Throws if the DB fails: an order must not
 * be priced without knowing the discounts. The storefront pages use the forgiving version in lib/queries.
 */
export async function findRunningPromotions(payload: Payload): Promise<Promotion[]> {
  const { docs } = await payload.find({
    collection: 'promotions',
    where: { active: { equals: true } },
    depth: 0,
    pagination: false,
  })
  return docs.filter((p) => isRunning(p))
}
