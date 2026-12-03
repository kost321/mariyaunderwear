/**
 * "Повідомити про наявність": SMS to shoppers waiting for a size (collection stock-requests) once it is back.
 *
 * Products' afterChange hook calls `restockedSizes` on every save (Torgsoft import or a hand edit) and, when
 * a size went from 0/absent to a positive stock, `notifyRestock` without waiting for it: the import saves
 * dozens of products and must not wait on TurboSMS. Each request gets at most one SMS and is then closed
 * (notified / failed / expired), so a size that sells out and comes back again does not text the same people.
 *
 * Outside production (staging, local dev) the SMS goes only to the numbers in SMS_TEST_PHONES: a staging
 * database restored from a production dump holds real customers' phones.
 */
import type { Payload } from 'payload'
import type { Product, StockRequest } from '@/payload-types'
import { isSizeAvailable } from '@/lib/stock'
import { normalizeUaPhone } from '@/lib/phone'
import { isProductionSite } from '@/lib/siteEnv'
import { sendSms } from '@/lib/turbosms'
import { reportFailure } from '@/lib/sentry'

/** A request older than this is closed without an SMS: the shopper has likely bought elsewhere. */
export const REQUEST_TTL_DAYS = 90

type Sizes = Product['sizes']

/**
 * Sizes that became orderable with this save. A product switched back on (active) counts all its available
 * sizes as new: while it was hidden its stock could change without anyone being told.
 */
export function restockedSizes(prev: Pick<Product, 'sizes' | 'active'> | undefined, next: Pick<Product, 'sizes' | 'active'>): string[] {
  if (!next.active) return []
  const nowAvailable = (next.sizes ?? []).filter(isSizeAvailable).map((s) => s.value)
  if (!prev || !prev.active) return nowAvailable
  const before = new Set((prev.sizes ?? []).filter(isSizeAvailable).map((s) => s.value))
  return nowAvailable.filter((value) => !before.has(value))
}

const SMS_LOCALES = ['uk', 'pl', 'en'] as const
type SmsLocale = (typeof SMS_LOCALES)[number]

/**
 * SMS texts, within 70 characters with the production link (one billed SMS; Polish letters also make it
 * Unicode). The link is the short /p/<id> address in the shopper's language.
 */
export function backInStockText(locale: string, sizes: string[], link: string): string {
  const lang: SmsLocale = (SMS_LOCALES as readonly string[]).includes(locale) ? (locale as SmsLocale) : 'uk'
  const list = sizes.join(', ')
  const many = sizes.length > 1
  if (lang === 'pl') {
    if (!sizes.length) return `Produkt znów dostępny: ${link}`
    return `${many ? 'Rozmiary' : 'Rozmiar'} ${list} znów ${many ? 'dostępne' : 'dostępny'}: ${link}`
  }
  if (lang === 'en') {
    if (!sizes.length) return `Back in stock: ${link}`
    return `${many ? 'Sizes' : 'Size'} ${list} ${many ? 'are' : 'is'} back in stock: ${link}`
  }
  if (!sizes.length) return `Товар, який ви чекали, знову є: ${link}`
  return `${many ? 'Розміри' : 'Розмір'} ${list} знову в наявності: ${link}`
}

/** mariyaunderwear.com/ua/p/123: no https:// (phones turn the domain into a link themselves), saves characters */
function shortLink(productId: number, locale: string): string {
  const base = (process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').replace(/^https?:\/\//, '').replace(/\/$/, '')
  const prefix = locale === 'pl' ? 'pl' : locale === 'en' ? 'en' : 'ua'
  return `${base}/${prefix}/p/${productId}`
}

/** Numbers that may get an SMS outside production (SMS_TEST_PHONES, comma separated, any common format). */
function testPhones(): Set<string> {
  return new Set(
    (process.env.SMS_TEST_PHONES ?? '')
      .split(',')
      .map((p) => normalizeUaPhone(p.trim()))
      .filter((p): p is string => Boolean(p)),
  )
}

/**
 * Texts everyone waiting for `sizes` of the product (and everyone waiting for "any size"). One SMS per phone
 * even if they asked for several sizes. Never throws: runs detached from the product save.
 */
export async function notifyRestock(payload: Payload, product: Pick<Product, 'id'>, sizes: string[]): Promise<void> {
  try {
    const { docs } = await payload.find({
      collection: 'stock-requests',
      where: {
        and: [
          { product: { equals: product.id } },
          { status: { equals: 'waiting' } },
          { or: [{ size: { in: sizes } }, { size: { exists: false } }, { size: { equals: '' } }] },
        ],
      },
      limit: 1000,
      pagination: false,
      depth: 0,
    })
    if (!docs.length) return

    const now = new Date()
    const close = (ids: number[], status: StockRequest['status'], note?: string) =>
      payload.update({
        collection: 'stock-requests',
        where: { id: { in: ids } },
        data: { status, notifiedAt: now.toISOString(), note: note ?? null },
        depth: 0,
      })

    const expiredBefore = now.getTime() - REQUEST_TTL_DAYS * 24 * 60 * 60 * 1000
    const expired = docs.filter((r) => new Date(r.createdAt).getTime() < expiredBefore)
    if (expired.length) await close(expired.map((r) => r.id), 'expired')

    // One SMS per phone: all of its sizes in one text
    const byPhone = new Map<string, StockRequest[]>()
    for (const r of docs) {
      if (expired.includes(r)) continue
      byPhone.set(r.phone, [...(byPhone.get(r.phone) ?? []), r])
    }

    const production = isProductionSite()
    const allowed = production ? null : testPhones()
    for (const [phone, requests] of byPhone) {
      const ids = requests.map((r) => r.id)
      if (allowed && !allowed.has(phone)) {
        console.info(`[stock-notify] ${phone}: не продакшн і номера немає в SMS_TEST_PHONES — SMS не надіслано`)
        await close(ids, 'failed', 'Тестовий сайт: номера немає в SMS_TEST_PHONES')
        continue
      }
      const askedSizes = [...new Set(requests.map((r) => r.size).filter((s): s is string => Boolean(s)))]
      // "Any size" (or several): name the sizes that came back; a single named size is the one they asked for
      const named = askedSizes.length ? askedSizes.filter((s) => sizes.includes(s)) : sizes.length === 1 ? sizes : []
      const sent = await sendSms(phone, backInStockText(requests[0].locale, named, shortLink(Number(product.id), requests[0].locale)))
      await close(ids, sent ? 'notified' : 'failed', sent ? undefined : 'Помилка відправки SMS (TurboSMS)')
    }
  } catch (err) {
    console.error('[stock-notify] Не вдалося розіслати SMS про наявність:', err)
    reportFailure('stock-notify', err)
  }
}
