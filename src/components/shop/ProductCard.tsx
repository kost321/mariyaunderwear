import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import type { ShopProduct } from '@/lib/pricing'
import { getMediaUrl, getMediaAlt } from '@/lib/media'
import { isProductInStock } from '@/lib/stock'
import { QuickAddButton } from '@/components/shop/QuickAddButton'
import { DiscountBadge, Price } from '@/components/shop/Price'
import { cn, colorLabel, isLightColor, shortProductTitle } from '@/lib/utils'

/**
 * Product card: photo with a round "+" that puts the product in the cart (QuickAddButton), then the short title (Нічна сорочка «Ранкова ніжність»; the full
 * one is in alt) and under it the price with the colour: 790 грн ● чайна роза.
 * No category line: in the catalog it repeats the chip that is already selected.
 * A sold-out card says so on the photo and is dimmed, so nobody opens it to find every size crossed out.
 * On promotion: the «−20%» badge on the photo and the regular price crossed out; never on a sold-out card (lib/pricing).
 * Server Component: a link to the product page, with the client "+" beside it.
 */
export function ProductCard({
  product,
  sizes = '(max-width: 768px) 50vw, 33vw',
  priority = false,
  className,
}: {
  product: ShopProduct
  sizes?: string
  /** For the first cards of a list: the top one is the page's LCP image, so it loads right away */
  priority?: boolean
  className?: string
}) {
  const t = useTranslations('Product')
  const title = product.title ?? ''
  // Take the first image from the gallery.
  const firstImage = product.images?.[0]?.image
  const url = getMediaUrl(firstImage)
  const alt = getMediaAlt(firstImage, title)
  const soldOut = !isProductInStock(product.sizes)

  // A model color card shows its own color (colorHex); otherwise the colors inside the card (colors[])
  const swatch = product.colorName ? product.colorHex : product.colors?.[0]?.hex
  const swatchName = product.colorName ?? product.colors?.[0]?.name
  const extraColors = product.colorName ? 0 : (product.colors?.length ?? 0) - 1

  // Legacy cards with several colours inside need a colour choice: the "+" is left out, the page has it
  const legacyColors = product.colors ?? []
  const quickColor = product.colorName ?? (legacyColors.length === 1 ? legacyColors[0].name : undefined)
  const quickAdd = !soldOut && (product.colorName || legacyColors.length <= 1)

  return (
    // The "+" is a button beside the link, not inside it; the overlay has the photo's size so it sits on the photo
    <div className={cn('group relative flex flex-col', className)}>
      {/* flex-col + flex-1 below: cards in a row share the row height, so the prices line up at the bottom */}
      <Link href={`/product/${product.slug}`} className="flex flex-1 flex-col">
        <div className="relative aspect-[3/4] overflow-hidden rounded-card bg-placeholder/40">
          {url ? (
            <Image
              src={url}
              alt={alt}
              fill
              sizes={sizes}
              priority={priority}
              quality={90}
              className={cn(
                'object-cover transition-transform duration-500 group-hover:scale-105',
                soldOut && 'opacity-75',
              )}
            />
          ) : (
            // Not dimmed when sold out (unlike the photo): the badge says it, and dimmed text would be unreadable
            <div className="flex h-full items-center justify-center text-sm text-brown">
              {t('noPhoto')}
            </div>
          )}
          {soldOut ? (
            <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1 text-xs text-ink shadow-[0_2px_8px_rgba(64,56,52,0.15)]">
              {t('outOfStock')}
            </span>
          ) : product.discountPercent ? (
            <DiscountBadge percent={product.discountPercent} className="absolute left-3 top-3" />
          ) : null}
        </div>

        {/* flex-1 + mt-auto: the price row sits at the same height in every card of a row, however many lines the title takes */}
        <div className="mt-3 flex flex-1 flex-col gap-1.5">
          <h3 className={cn('text-sm leading-5 sm:text-[15px] sm:leading-[22px]', soldOut ? 'text-ink/75' : 'text-ink')}>
            {shortProductTitle(title)}
          </h3>
          <div className="mt-auto flex items-center gap-2.5">
            <p
              className={cn(
                'whitespace-nowrap text-sm leading-5 sm:text-[15px] sm:leading-[22px]',
                product.oldPrice ? 'text-ink' : 'text-brown',
              )}
            >
              <Price price={product.price} oldPrice={product.oldPrice} oldClassName="ml-0.5 text-[13px]" />
            </p>
            {swatch && (
              <span className="flex min-w-0 items-center gap-1.5 text-sm leading-5 text-brown">
                <span
                  aria-hidden
                  className={cn('h-2.5 w-2.5 shrink-0 rounded-full border', isLightColor(swatch) ? 'border-brown/40' : 'border-transparent')}
                  style={{ backgroundColor: swatch }}
                />
                {/* Two prices leave no room for the colour name in a phone's half-width card: the dot stays, the name is read out */}
                {swatchName && <span className={cn('truncate', product.oldPrice && 'max-sm:sr-only')}>{colorLabel(swatchName).toLowerCase()}</span>}
                {extraColors > 0 && <span className="shrink-0">+{extraColors}</span>}
              </span>
            )}
          </div>
        </div>
      </Link>
      {quickAdd && (
        <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[3/4]">
          <QuickAddButton
            product={{
              id: String(product.id),
              title,
              price: product.price,
              oldPrice: product.oldPrice,
              slug: product.slug ?? '',
              image: url ?? undefined,
              color: quickColor ?? undefined,
              sizes: (product.sizes ?? []).map((s) => ({ value: s.value, stock: s.stock })),
            }}
          />
        </div>
      )}
    </div>
  )
}
