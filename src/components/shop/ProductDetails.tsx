'use client'

import { useRef, useState } from 'react'
import Image, { getImageProps, type ImageProps } from 'next/image'
import { useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import type { ShopProduct } from '@/lib/pricing'
import { getMediaUrl, getMediaAlt } from '@/lib/media'
import { cn, colorLabel, scrollBehavior, shortProductTitle } from '@/lib/utils'
import { sortByColor } from '@/lib/colors'
import { QuantityStepper } from '@/components/shop/QuantityStepper'
import { SizeChart } from '@/components/shop/SizeChart'
import { PhotoLightbox } from '@/components/shop/PhotoLightbox'
import { QuickOrderModal } from '@/components/shop/QuickOrderModal'
import { DiscountBadge, Price } from '@/components/shop/Price'
import { StockNotifyModal } from '@/components/shop/StockNotifyModal'
import { Stars } from '@/components/shop/reviews/Stars'
import { useCart } from '@/hooks/useCart'
import { isProductInStock, isSizeAvailable } from '@/lib/stock'
import { productMaterials } from '@/lib/catalog'
import type { CartItem } from '@/types/shop'

const photoFrame = 'relative overflow-hidden rounded-card bg-placeholder/40'

// 1×1 transparent GIF: inline, so choosing it costs no download
const BLANK_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

/**
 * The first photo of a gallery that CSS hides on the other screen size (MobileGallery is lg:hidden, the
 * desktop gallery hidden below lg). Both are in the HTML, and with next/image `priority` both photos were
 * preloaded at full size: phones downloaded the desktop photo too. In <picture>, where `hiddenAt` matches,
 * the browser takes the inline blank image instead, so each screen fetches only the photo it shows — still
 * early and with high priority (no lazy loading, the photo is the page's LCP).
 */
function FirstPhoto({ hiddenAt, ...image }: ImageProps & { hiddenAt: string }) {
  const { props } = getImageProps({ ...image, loading: 'eager', fetchPriority: 'high' })
  return (
    <picture>
      <source media={hiddenAt} srcSet={BLANK_IMAGE} />
      {/* eslint-disable-next-line @next/next/no-img-element -- the <img> next/image would render, inside <picture> */}
      <img {...props} alt={props.alt} />
    </picture>
  )
}

/**
 * Interactive part of the product card (Figma design "Product"):
 *  - gallery: on desktop (~58% of the width) a large photo with a column of thumbnails on its left;
 *    on phones a swipeable carousel with dots (MobileGallery);
 *  - product panel: title, price, color, size, "Add to cart";
 *  - quick order. The description sits under the gallery (ProductDescription in page.tsx).
 *
 * Data arrives as props from the server page.tsx, so this
 * client component does not fetch anything itself.
 */
/**
 * Phone gallery: one photo per screen width, swiped with CSS scroll-snap; the dots show the position and
 * jump to a photo. Tapping a photo opens the full-screen viewer at that photo.
 */
function MobileGallery({
  photos,
  active,
  onChange,
  onOpen,
}: {
  photos: { url: string; alt: string }[]
  active: number
  onChange: (i: number) => void
  onOpen: () => void
}) {
  const t = useTranslations('Product')
  const track = useRef<HTMLDivElement>(null)

  // The swipe position decides which dot is active (and which photo the viewer opens on)
  const onScroll = () => {
    const el = track.current
    if (!el) return
    const i = Math.round(el.scrollLeft / el.clientWidth)
    if (i !== active) onChange(i)
  }
  const goTo = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: scrollBehavior() })

  // Same placeholder as on the catalog card
  if (!photos.length)
    return (
      <div className="flex aspect-[3/4] items-center justify-center rounded-card bg-placeholder/40 text-sm text-brown lg:hidden">
        {t('noPhoto')}
      </div>
    )

  return (
    <div className="lg:hidden">
      <div
        ref={track}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-card [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((photo, i) => (
          <button
            key={photo.url + i}
            type="button"
            onClick={onOpen}
            className="relative aspect-[3/4] w-full shrink-0 snap-center bg-placeholder/40"
            aria-label={t('photoOfZoom', { n: i + 1, total: photos.length })}
          >
            {/* The carousel is in the HTML on desktop too, only hidden (lg:hidden): the first photo is fetched only below lg */}
            {i === 0 ? (
              <FirstPhoto hiddenAt="(min-width: 1024px)" src={photo.url} alt={photo.alt} fill quality={85} sizes="100vw" className="object-cover" />
            ) : (
              <Image src={photo.url} alt={photo.alt} fill quality={85} sizes="100vw" className="object-cover" />
            )}
          </button>
        ))}
      </div>
      {photos.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5">
          {photos.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={t('photo', { n: i + 1 })}
              aria-current={i === active}
              // A 24px tap target around a small dot
              className="flex h-6 w-6 items-center justify-center"
            >
              <span className={cn('h-1.5 rounded-full transition-all', i === active ? 'w-4 bg-ink' : 'w-1.5 bg-brown/30')} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Composition and care for the block under the buy button (lib/productText, computed on the server) */
export type ProductFacts = { composition: string | null; care: string[] }

const infoLink = 'text-ink underline underline-offset-2 hover:no-underline'

/**
 * Short answers right under the buy button, the questions that stop a purchase: how to wash it, how it is delivered and paid for, how to return it. One or two lines each, with a link to
 * the full terms. Opening one item closes the others, so the sticky panel stays within the screen. Delivery and returns wording follows
 * the trust strip on the home page and the /delivery page.
 */
function BuyInfo({ facts }: { facts?: ProductFacts }) {
  const t = useTranslations('Product.info')
  const care = facts?.care ?? []
  const items: { id: string; title: string; body: React.ReactNode }[] = [
    // The composition is shown in the panel itself (under the SKU), so this item holds the care text only
    ...(care.length
      ? [
          {
            id: 'care',
            title: t('care'),
            body: (
              <>
                {care.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </>
            ),
          },
        ]
      : []),
    {
      id: 'delivery',
      title: t('delivery'),
      body: (
        <p>
          {t('deliveryText')}{' '}
          <Link href="/delivery" className={infoLink}>
            {t('more')}
          </Link>
        </p>
      ),
    },
    {
      id: 'returns',
      title: t('returns'),
      body: (
        <p>
          {t('returnsText')}{' '}
          <Link href="/delivery#returns" className={infoLink}>
            {t('howToReturn')}
          </Link>
        </p>
      ),
    },
  ]
  // Closed at first, one item open at a time: an open item made the sticky panel taller than the screen.
  // The composition itself is always visible in the panel (under the SKU).
  const [open, setOpen] = useState<string | null>(null)

  return (
    <div className="mt-6 border-t border-brown/15">
      {items.map((item) => {
        const isOpen = open === item.id
        const id = `buy-info-${item.id}`
        return (
          <div key={item.id} className="border-b border-brown/15">
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : item.id)}
              aria-expanded={isOpen}
              aria-controls={id}
              className="flex w-full items-center justify-between py-4 text-left text-sm text-ink"
            >
              {item.title}
              <ChevronDown className={cn('h-4 w-4 text-brown transition-transform', isOpen && 'rotate-180')} strokeWidth={1.5} aria-hidden />
            </button>
            {isOpen && (
              <div id={id} className="-mt-1 space-y-1 pb-4 text-sm leading-6 text-brown">
                {item.body}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function ProductDetails({
  product,
  discontinued = false,
  colorVariants = [],
  facts,
  description,
  rating,
}: {
  product: ShopProduct
  /**
   * An inactive product opened by its link (getDiscontinuedProduct): «Знято з продажу» in place of the price,
   * no sizes, buttons or buy bar; the colours of the model that are on sale lead on.
   */
  discontinued?: boolean
  /** Other color cards of the same model (linked by the model field). */
  colorVariants?: ShopProduct[]
  /** One-line composition and care for the block under the buy button (lib/productText, computed on the server) */
  facts?: ProductFacts
  /** Description, characteristics: under the gallery on desktop (beside the sticky panel), after the panel on phones */
  description?: React.ReactNode
  /** Average rating and review count: stars under the title, a link down to the reviews */
  rating?: { average: number; count: number }
}) {
  const t = useTranslations('Product')
  const tNotify = useTranslations('StockNotify')
  const { items: cartItems, addItem } = useCart()
  const title = product.title ?? ''

  const images = product.images ?? []
  const sizes = product.sizes ?? []
  const colors = sortByColor(product.colors ?? [], (c) => c.name)
  const materials = productMaterials(product)

  // Show the switcher links only if the model has at least 2 color cards. A discontinued product is not among
  // them (active ones only), so any colour on sale is worth showing.
  const showVariantSwitch = colorVariants.length > (discontinued ? 0 : 1)

  const [activeImage, setActiveImage] = useState(0)
  // A size without a positive stock (0 or empty) is sold out and crossed out (lib/stock).
  const soldOut = (s: { stock?: number | null }) => !isSizeAvailable(s)
  const allSoldOut = !isProductInStock(sizes)
  // A size is picked for the shopper only when a single one can be ordered: picking the first available one
  // silently put whatever size that was into the cart
  const availableSizes = sizes.filter((s) => !soldOut(s))
  const [size, setSize] = useState<string | undefined>(availableSizes.length === 1 ? availableSizes[0].value : undefined)
  // "Оберіть розмір": set when buying without a size, cleared when one is picked
  const [sizeMissing, setSizeMissing] = useState(false)
  const sizesBlock = useRef<HTMLDivElement>(null)
  const [color, setColor] = useState<string | undefined>(colors[0]?.name)
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  // "Повідомити про наявність": for a crossed-out size, or for any size while the whole card is sold out
  const [notifyOpen, setNotifyOpen] = useState(false)
  const soldOutSizes = sizes.filter(soldOut).map((s) => s.value)
  const [lightboxOpen, setLightboxOpen] = useState(false)

  const selectedStock = sizes.find((s) => s.value === size)?.stock
  const maxQuantity = typeof selectedStock === 'number' && selectedStock > 0 ? selectedStock : 1

  const mainImage = images[activeImage]?.image
  const mainUrl = getMediaUrl(mainImage)
  const mainAlt = getMediaAlt(mainImage, title)

  // Photos for the full-screen viewer (skip entries without a file).
  const lightboxPhotos = images.flatMap((item) => {
    const url = getMediaUrl(item.image)
    return url ? [{ url, alt: getMediaAlt(item.image, title) }] : []
  })

  // Cart / quick-order line built from the current selection on the page.
  const selectedItem: CartItem = {
    productId: String(product.id),
    title,
    price: product.price,
    oldPrice: product.oldPrice,
    slug: product.slug ?? '',
    image: getMediaUrl(images[0]?.image),
    size,
    // If the model is split into color cards, the color comes from the card,
    // otherwise from the legacy colors array (selection within the page).
    color: showVariantSwitch ? (product.colorName ?? undefined) : color,
    quantity,
    maxQuantity: typeof selectedStock === 'number' && selectedStock > 0 ? selectedStock : undefined,
  }

  // The same line already in the cart: the cart never holds more than the size's stock (useCart clamps),
  // so say it here instead of a silent "Додано ✓" that adds nothing
  const inCart = size
    ? (cartItems.find(
        (i) => i.productId === selectedItem.productId && i.size === size && i.color === selectedItem.color,
      )?.quantity ?? 0)
    : 0
  const canAdd = Math.max(0, maxQuantity - inCart)
  const cartHasAll = inCart > 0 && canAdd === 0

  function handleSelectSize(value: string, stock?: number | null) {
    setSize(value)
    setSizeMissing(false)
    if (typeof stock === 'number' && stock > 0) setQuantity((q) => Math.min(q, stock))
  }

  /** No size picked yet: bring the sizes into view and ask for one instead of adding a product without a size. */
  function needsSize() {
    if (sizes.length === 0 || size) return false
    setSizeMissing(true)
    sizesBlock.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
    return true
  }

  function handleAddToCart() {
    if (allSoldOut || needsSize() || cartHasAll) return
    addItem(selectedItem)
    setAdded(true)
    setTimeout(() => setAdded(false), 2000)
  }

  // A sold-out colour keeps its full colour (dimmed, navy read as light blue) and is only crossed by a diagonal,
  // dark with a white edge so it shows on any colour
  const swatchClass = (active: boolean, unavailable = false) =>
    cn(
      // 36px swatch, 44px tap target (before: — after: draws the sold-out diagonal)
      "relative block h-9 w-9 rounded-full border transition-transform before:absolute before:-inset-1 before:rounded-full before:content-['']",
      active ? 'border-ink ring-1 ring-ink ring-offset-2' : 'border-brown/30 hover:scale-105',
      unavailable &&
        "after:absolute after:left-1/2 after:top-[-3px] after:h-[calc(100%+6px)] after:w-[1.5px] after:-translate-x-1/2 after:rotate-45 after:bg-ink after:shadow-[0_0_0_1px_white] after:content-['']",
    )

  // Other colours of the model that can be ordered now: offered when this one is sold out
  const inStockColors = colorVariants.filter((v) => v.id !== product.id && isProductInStock(v.sizes))

  const label = 'text-xs text-ink'

  const addButton = (className?: string) => (
    <button
      type="button"
      onClick={handleAddToCart}
      disabled={allSoldOut || (cartHasAll && !added)}
      className={cn(
        'h-10 w-full rounded-card bg-ink text-sm text-white transition-colors hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-ink',
        className,
      )}
    >
      {allSoldOut ? t('outOfStock') : added ? t('added') : cartHasAll ? t('alreadyInCart') : t('addToCart')}
    </button>
  )

  return (
    // Desktop: the gallery takes ~58% of the width (for clothes the photo is the main argument), thumbnails in a
    // column on its left, the description under it. The product panel spans both rows and is sticky, so the
    // colour and the buy button stay at hand while reading. Phones: gallery, panel, description.
    <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:gap-x-12 xl:gap-x-16">
      {/* MOBILE GALLERY: the photos as a swipeable carousel with dots (no thumbnail strip) */}
      <MobileGallery
        photos={lightboxPhotos}
        active={activeImage}
        onChange={setActiveImage}
        onOpen={() => setLightboxOpen(true)}
      />

      {/* DESKTOP GALLERY: large photo, thumbnails in a column on its left */}
      <div className="hidden lg:col-start-1 lg:row-start-1 lg:grid lg:grid-cols-[80px_minmax(0,1fr)] lg:gap-4">
        {/* col-start-2: with one photo or none there is no thumbnail column, and the photo would drop into the 80px cell */}
        <div className="relative aspect-[3/4] overflow-hidden rounded-card bg-placeholder/40 lg:order-2 lg:col-start-2">
          {mainUrl ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="absolute inset-0 cursor-zoom-in"
              aria-label={t('zoom')}
            >
              {/* Hidden below lg (the carousel shows the photos there), so phones do not fetch it */}
              <FirstPhoto hiddenAt="(max-width: 1023px)" src={mainUrl} alt={mainAlt} fill quality={90} sizes="720px" className="object-cover" />
            </button>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-brown">{t('noPhoto')}</div>
          )}
        </div>

        {images.length > 1 && (
          // Desktop: the column is as tall as the photo (absolute inside the stretched grid cell) and scrolls if longer
          <div className="lg:relative lg:order-1">
            <div className="absolute inset-0 flex flex-col gap-3 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {images.map((item, i) => {
                const thumb = getMediaUrl(item.image)
                return (
                  <button
                    key={item.id ?? i}
                    type="button"
                    onClick={() => setActiveImage(i)}
                    className={cn(
                      photoFrame,
                      'aspect-[3/4] w-full shrink-0 transition-opacity',
                      i === activeImage ? 'opacity-100' : 'opacity-50 hover:opacity-80',
                    )}
                    aria-label={t('photo', { n: i + 1 })}
                    aria-current={i === activeImage}
                  >
                    {thumb && <Image src={thumb} alt="" fill quality={85} sizes="80px" className="object-cover" />}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* PRODUCT PANEL: a plain column, no frame; sticky on desktop (scrolls inside itself on short screens) */}
      <div className="mt-8 lg:sticky lg:top-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:-mx-2 lg:mt-0 lg:max-h-[calc(100vh-4rem)] lg:self-start lg:overflow-y-auto lg:px-2 lg:pb-2 lg:[scrollbar-width:thin]">
        {/* The model name in the page-title style; the colour is picked with the swatches below.
            The full title stays in <title> and the structured data. */}
        <h1 className="font-serif text-[30px] leading-[36px] text-ink-text lg:text-[40px] lg:leading-[46px]">
          {shortProductTitle(title)}
        </h1>
        {rating && (
          <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm text-brown hover:text-ink">
            <Stars value={rating.average} size={14} />
            <span className="underline-offset-2 hover:underline">{t('reviewsCount', { count: rating.count })}</span>
          </a>
        )}
        {discontinued ? (
          <>
            <p className="mt-3 inline-flex rounded-full bg-cream px-4 py-1.5 text-sm text-ink lg:mt-4">{t('discontinued')}</p>
            <p className="mt-3 text-sm leading-6 text-brown">{t('discontinuedText')}</p>
          </>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 lg:mt-4">
            <p className="text-2xl text-ink">
              <Price price={product.price} oldPrice={product.oldPrice} oldClassName="ml-1 text-lg" />
            </p>
            {product.discountPercent && <DiscountBadge percent={product.discountPercent} />}
          </div>
        )}
        {product.sku && <p className="mt-4 text-xs text-brown">{t('sku', { sku: product.sku })}</p>}
        {/* The composition right by the price: the name says «шовк Армані», shoppers want to know what it is */}
        {facts?.composition && (
          <p className={cn('text-xs text-brown', product.sku ? 'mt-1' : 'mt-4')}>{t('composition', { value: facts.composition })}</p>
        )}
        {materials.length > 0 && (
          <p className={cn('text-xs text-brown', product.sku || facts?.composition ? 'mt-1' : 'mt-4')}>
            {t('material')}{' '}
            {materials.map((m, i) => (
              <span key={m.id}>
                {i > 0 && ', '}
                <Link href={`/catalog?material=${m.slug}`} className="underline-offset-2 hover:text-brown hover:underline">
                  {(m.title ?? '').toLowerCase()}
                </Link>
              </span>
            ))}
          </p>
        )}

        {/* Colors: variant cards (navigate on click) */}
        {showVariantSwitch && (
          <div className="mt-8">
            <p className={label}>
              {discontinued
                ? t('otherColors')
                : `${t('color')}${product.colorName ? `: ${colorLabel(product.colorName)}` : ''}`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {colorVariants.map((v) => {
                const isCurrent = v.id === product.id
                const name = v.colorName ? colorLabel(v.colorName) : (v.title ?? '')
                const style = { backgroundColor: v.colorHex ?? '#ddd' }
                const unavailable = !isProductInStock(v.sizes)
                const hint = unavailable ? t('colorSoldOut', { name }) : name
                return isCurrent ? (
                  <span key={v.id} role="img" title={hint} aria-label={t('selected', { label: hint })} aria-current="true" className={swatchClass(true, unavailable)} style={style} />
                ) : (
                  <Link key={v.id} href={`/product/${v.slug}`} title={hint} aria-label={hint}>
                    <span className={swatchClass(false, unavailable)} style={style} />
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {/* Colors: selection inside a single card (model not split into variants) */}
        {!discontinued && !showVariantSwitch && colors.length > 0 && (
          <div className="mt-8">
            <p className={label}>
              {t('color')}
              {color ? `: ${colorLabel(color)}` : ''}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {colors.map((c) => (
                <button
                  key={c.id ?? c.name}
                  type="button"
                  onClick={() => setColor(c.name)}
                  title={colorLabel(c.name)}
                  aria-label={colorLabel(c.name)}
                  aria-pressed={color === c.name}
                  className={swatchClass(color === c.name)}
                  style={{ backgroundColor: c.hex ?? '#ddd' }}
                />
              ))}
            </div>
          </div>
        )}

        {discontinued && (
          <Link
            href="/catalog"
            className="mt-8 flex h-11 w-full items-center justify-center rounded-card border border-brown/40 text-sm text-brown transition-colors hover:border-ink hover:text-ink lg:h-10"
          >
            {t('toCatalog')}
          </Link>
        )}

        {/* Sizes */}
        {!discontinued && sizes.length > 0 && (
          <div
            ref={sizesBlock}
            className={cn(
              'mt-5 scroll-mt-24 rounded-card transition-colors duration-300',
              sizeMissing && '-mx-3 bg-[#f4efeb] px-3 py-3',
            )}
          >
            <p className={label}>
              {t('size')}
              {sizeMissing && (
                <span role="alert" className="ml-2 font-medium text-[#a0463c]">
                  {t('chooseSize')}
                </span>
              )}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {sizes.map((s) => (
                <button
                  key={s.id ?? s.value}
                  type="button"
                  onClick={() => handleSelectSize(s.value, s.stock)}
                  disabled={soldOut(s)}
                  aria-pressed={size === s.value}
                  title={soldOut(s) ? t('outOfStock') : undefined}
                  className={cn(
                    // 36px capsule, 44px tap target: the gap-2 between sizes leaves room for the 4px around each
                    "relative flex h-9 min-w-9 items-center justify-center rounded-full border px-2.5 text-xs transition-colors before:absolute before:-inset-1 before:content-['']",
                    soldOut(s)
                      ? 'cursor-not-allowed border-[#d4d4d4] text-brown/40 line-through'
                      : size === s.value
                        ? 'border-ink bg-ink text-white'
                        : 'border-[#a3a3a3] text-brown hover:border-ink',
                  )}
                >
                  {s.value}
                </button>
              ))}
            </div>
            {/* Some sizes crossed out, others orderable: a quiet way to wait for the missing one */}
            {!allSoldOut && soldOutSizes.length > 0 && (
              <p className="mt-3 text-[13px] leading-5 text-brown">
                {tNotify.rich('missingSize', {
                  link: (chunks) => (
                    <button
                      type="button"
                      onClick={() => setNotifyOpen(true)}
                      // 44px tap target around a line of text
                      className="relative text-ink underline underline-offset-2 before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:no-underline"
                    >
                      {chunks}
                    </button>
                  ),
                })}
              </p>
            )}
          </div>
        )}

        {!discontinued && (
          <div className="mt-3">
            <SizeChart html={product.sizeChartHtml} selected={size} />
          </div>
        )}

        {/* Quantity only when something can be ordered (quick order: see below) */}
        {!discontinued && !allSoldOut && (
          <div className="mt-5 flex items-center justify-between">
            <p className={label}>{t('quantity')}</p>
            <QuantityStepper value={quantity} onChange={setQuantity} max={maxQuantity} />
          </div>
        )}
        {!discontinued && !allSoldOut && inCart > 0 && (
          <p className="mt-2 text-right text-[13px] text-brown">
            {cartHasAll
              ? t('inCartAll', { count: inCart })
              : inCart + quantity > maxQuantity
                ? t('inCartMore', { count: inCart, more: canAdd })
                : t('inCart', { count: inCart })}
          </p>
        )}

        {discontinued ? null : allSoldOut ? (
          <>
            {/* Sold out: the disabled button stays in the panel on every screen (no sticky bar), with a way out */}
            {addButton('mt-6')}
            <button
              type="button"
              onClick={() => setNotifyOpen(true)}
              className="mt-2 h-11 w-full rounded-card border border-brown/40 text-sm text-brown transition-colors hover:border-ink hover:text-ink lg:h-10"
            >
              {tNotify('notifyMe')}
            </button>
            {inStockColors.length > 0 && (
              <p className="mt-3 text-sm leading-6 text-brown">
                {t('colorEnded')}{' '}
                {inStockColors.map((v, i) => (
                  <span key={v.id}>
                    {i > 0 && ', '}
                    <Link href={`/product/${v.slug}`} className="text-ink underline underline-offset-2 hover:no-underline">
                      {v.colorName ? colorLabel(v.colorName).toLowerCase() : v.title}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </>
        ) : (
          <>
            {/* On desktop the button is in the panel; on mobile it is pinned to the bottom of the screen */}
            {addButton('mt-5 hidden lg:block')}
            <button
              type="button"
              onClick={() => !needsSize() && setQuickOpen(true)}
              className="mt-2 h-11 w-full rounded-card border border-brown/40 text-sm lg:h-10 text-brown transition-colors hover:border-brown"
            >
              {t('oneClick')}
            </button>
          </>
        )}
        {/* "Додано ✓" is only a change of the button's text, which screen readers keep quiet about: said here */}
        <p role="status" className="sr-only">
          {added ? t('addedStatus') : ''}
        </p>

        {!discontinued && <BuyInfo facts={facts} />}
      </div>

      {description && <div className="mt-12 lg:col-start-1 lg:row-start-2 lg:mt-20">{description}</div>}

      {/* data-sticky-buy: the layout adds bottom padding to <body> so the bar does not cover the footer */}
      {!discontinued && !allSoldOut && (
        <div
          data-sticky-buy
          className="fixed inset-x-0 bottom-0 z-30 border-t border-brown/10 bg-white/95 px-[var(--gutter)] pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden"
        >
          {addButton('h-12 text-base')}
        </div>
      )}

      {lightboxOpen && (
        <PhotoLightbox
          photos={lightboxPhotos}
          index={Math.min(activeImage, lightboxPhotos.length - 1)}
          onChange={setActiveImage}
          onClose={() => setLightboxOpen(false)}
        />
      )}
      <QuickOrderModal open={quickOpen} onClose={() => setQuickOpen(false)} item={selectedItem} />
      <StockNotifyModal
        open={notifyOpen}
        onClose={() => setNotifyOpen(false)}
        product={{ id: product.id, title, color: selectedItem.color, image: selectedItem.image }}
        sizes={soldOutSizes}
        allowAny={allSoldOut}
      />
    </div>
  )
}
