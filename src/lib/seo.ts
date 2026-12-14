import type { Metadata } from 'next'
import { routing, localePath, type Locale } from '@/i18n/routing'

/**
 * canonical + hreflang для сторінки.
 * `path` — шлях без мовного префікса: '' (головна), '/catalog',
 * '/product/slug'. Відносні URL резолвляться через metadataBase.
 * `translated` — мови, якими сторінка справді перекладена (за замовчуванням усі). Неперекладена
 * сторінка — копія української: canonical веде на /ua, а в hreflang її немає. Інакше Google
 * сам вибирає /ua і пише в Search Console «Дублікат, Google вибрав іншу канонічну сторінку».
 */
export function alternates(
  locale: Locale,
  path: string,
  translated: readonly Locale[] = routing.locales,
): Metadata['alternates'] {
  const languages: Record<string, string> = {}
  for (const l of translated) languages[l] = `${localePath(l)}${path}`
  languages['x-default'] = `${localePath(routing.defaultLocale)}${path}`

  return {
    canonical: `${localePath(translated.includes(locale) ? locale : routing.defaultLocale)}${path}`,
    languages,
  }
}

/**
 * Мови, якими перекладено товар: українська завжди, польська й англійська — коли в них є власна
 * назва. `title` — значення поля з запиту `locale: 'all'`: { uk, pl, en }.
 */
export function productLocales(title: unknown): Locale[] {
  const byLocale = (title && typeof title === 'object' ? title : {}) as Partial<Record<Locale, unknown>>
  return routing.locales.filter(
    (l) => l === routing.defaultLocale || (typeof byLocale[l] === 'string' && (byLocale[l] as string).trim() !== ''),
  )
}
