import { useTranslations } from 'next-intl'
import { cn, formatPrice } from '@/lib/utils'

/**
 * A price; on promotion the regular price is crossed out after it. Crossed-out text is not announced by
 * screen readers, so both prices are named for them. `quantity` multiplies both (a cart line).
 * Colour and size of the current price come from the parent.
 */
export function Price({
  price,
  oldPrice,
  quantity = 1,
  oldClassName,
}: {
  price: number
  oldPrice?: number
  quantity?: number
  /** Extra classes of the crossed-out price (its size beside a large current price) */
  oldClassName?: string
}) {
  const t = useTranslations('Common')
  const currency = t('currency')
  if (!oldPrice) return <>{formatPrice(price * quantity, currency)}</>
  return (
    <>
      <span className="whitespace-nowrap">
        <span className="sr-only">{t('salePrice')} </span>
        {formatPrice(price * quantity, currency)}
      </span>{' '}
      <s className={cn('whitespace-nowrap font-normal text-brown', oldClassName)}>
        <span className="sr-only">{t('regularPrice')} </span>
        {formatPrice(oldPrice * quantity, currency)}
      </s>
    </>
  )
}

/** «−20%»: the pink capsule on a product photo and beside the price on the product page. */
export function DiscountBadge({ percent, className }: { percent: number; className?: string }) {
  const t = useTranslations('Common')
  return (
    <span className={cn('rounded-full bg-pink px-3 py-1 text-xs font-medium tabular-nums text-ink', className)}>
      <span className="sr-only">{t('discount', { percent })}</span>
      <span aria-hidden>−{percent}%</span>
    </span>
  )
}
