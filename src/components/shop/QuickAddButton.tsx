'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Plus } from 'lucide-react'
import { useCart } from '@/hooks/useCart'
import { isSizeAvailable } from '@/lib/stock'
import { cn, shortProductTitle } from '@/lib/utils'
import type { CartItem } from '@/types/shop'

export type QuickAddProduct = {
  id: string
  title: string
  price: number
  /** Regular price while the product is on promotion */
  oldPrice?: number
  slug: string
  image?: string
  /** The card's colour: its own colour, or the only one of the legacy colours array */
  color?: string
  sizes: { value: string; stock?: number | null }[]
}

/**
 * The round "+" on a product card's photo puts the product in the cart without opening its page.
 * One size in stock: added at once. Several: a small size picker opens over the bottom of the photo,
 * a size click adds it and closes the picker. The "+" turns into a tick for a moment, the header
 * counter grows and a screen reader hears "Товар додано в кошик".
 * Sits beside the card's link, not inside it: a button inside a link is invalid and both would fire.
 */
export function QuickAddButton({ product }: { product: QuickAddProduct }) {
  const t = useTranslations('Product')
  const { items, addItem } = useCart()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<'added' | 'full' | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const plus = useRef<HTMLButtonElement>(null)
  const pickerId = useId()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const available = product.sizes.filter(isSizeAvailable)
  const inCart = (size: string) =>
    items.find((i) => i.productId === product.id && i.size === size && i.color === product.color)?.quantity ?? 0
  // Every unit of this size is already in the cart (the cart never holds more than the stock)
  const isFull = (s: { value: string; stock?: number | null }) => inCart(s.value) >= (s.stock ?? 0)

  useEffect(() => () => clearTimeout(timer.current), [])

  // The picker closes on a click or tap anywhere else, and on Escape (focus goes back to the "+")
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      plus.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function flash(next: 'added' | 'full') {
    setStatus(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setStatus(null), 1800)
  }

  function add(size: { value: string; stock?: number | null }) {
    setOpen(false)
    plus.current?.focus()
    if (isFull(size)) return flash('full')
    const item: CartItem = {
      productId: product.id,
      title: product.title,
      price: product.price,
      oldPrice: product.oldPrice,
      slug: product.slug,
      image: product.image,
      size: size.value,
      color: product.color,
      quantity: 1,
      maxQuantity: size.stock ?? undefined,
    }
    addItem(item)
    flash('added')
  }

  function onPlus() {
    if (available.length === 1) return add(available[0])
    setOpen((o) => !o)
  }

  // Move focus into the picker when it opens, so a keyboard user lands on the sizes
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLButtonElement>('[data-size]:not(:disabled)')?.focus()
  }, [open])

  const name = shortProductTitle(product.title)
  const done = status !== null

  return (
    <div
      ref={root}
      // Closes when focus leaves the picker and the "+" (Tab past the last size)
      onBlur={(e) => {
        if (open && !root.current?.contains(e.relatedTarget as Node)) setOpen(false)
      }}
      // Only the picker and the "+" catch clicks: the rest of this strip lets them through to the photo link
      className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-center sm:inset-x-3 sm:bottom-3"
    >
      <div
        id={pickerId}
        role="group"
        aria-label={t('chooseSize')}
        hidden={!open}
        className="pointer-events-auto mb-2 w-full origin-bottom animate-quick-add rounded-[20px] bg-white p-3 shadow-[0_2px_8px_rgba(64,56,52,0.25)]"
      >
        <p className="text-center text-xs text-brown">{t('chooseSize')}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {/* Only the sizes in stock: the small picker has no room to explain crossed-out ones, the page shows them */}
          {available.map((s) => {
            const full = isFull(s)
            return (
              <button
                key={s.value}
                type="button"
                data-size
                disabled={full}
                onClick={() => add(s)}
                title={full ? t('alreadyInCart') : undefined}
                aria-label={full ? `${s.value}, ${t('alreadyInCart')}` : s.value}
                className={cn(
                  // 36px capsule, 44px tap target: the gap-2 between sizes leaves room for the 4px around each
                  "relative flex h-9 min-w-9 items-center justify-center rounded-full border px-2.5 text-xs transition-colors before:absolute before:-inset-1 before:content-['']",
                  full
                    ? 'cursor-not-allowed border-[#d4d4d4] text-brown/40'
                    : 'border-[#a3a3a3] text-brown hover:border-ink hover:text-ink',
                )}
              >
                {s.value}
              </button>
            )
          })}
        </div>
      </div>

      {/* Nothing was added because the cart already holds every unit: a tick alone would read as "added" */}
      {status === 'full' && (
        <span aria-hidden className="mb-2 animate-quick-add rounded-full bg-white px-3 py-1 text-xs text-ink shadow-[0_2px_8px_rgba(64,56,52,0.15)]">
          {t('alreadyInCart')}
        </span>
      )}

      <button
        ref={plus}
        type="button"
        onClick={onPlus}
        aria-label={t('quickAdd', { title: name })}
        aria-expanded={available.length > 1 ? open : undefined}
        aria-controls={available.length > 1 ? pickerId : undefined}
        className={cn(
          // 34px circle, 44px tap target. White with a shadow stays visible on light and dark garments alike
          "pointer-events-auto relative flex h-[34px] w-[34px] items-center justify-center rounded-full shadow-[0_2px_8px_rgba(64,56,52,0.25)] transition-colors before:absolute before:-inset-[5px] before:rounded-full before:content-['']",
          done || open ? 'bg-ink text-white' : 'bg-white text-ink group-hover:bg-ink group-hover:text-white',
        )}
      >
        {done ? <Check className="h-4 w-4" strokeWidth={1.5} /> : <Plus className="h-4 w-4" strokeWidth={1.25} />}
      </button>

      <span role="status" className="sr-only">
        {status === 'added' ? t('addedStatus') : status === 'full' ? t('alreadyInCart') : ''}
      </span>
    </div>
  )
}
