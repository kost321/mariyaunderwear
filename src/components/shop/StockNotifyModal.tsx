'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { Check, Loader2, X } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { normalizeUaPhone, UA_PHONE_PREFIX, uaPhoneDigits } from '@/lib/phone'
import { focusFirstInvalid } from '@/lib/formErrors'
import { cn, colorLabel, shortProductTitle } from '@/lib/utils'
import { usePhoneMask } from '@/hooks/usePhoneMask'
import { useModalFocus } from '@/hooks/useModalFocus'
import { FormField } from '@/components/shop/FormField'

/** "Any size" in the size choice: sent as null */
const ANY = ''

/**
 * "Повідомити про наявність": phone + the sold-out size to wait for; saved by /api/stock-request, one SMS
 * when the size is back (lib/stockNotify). "Any size" is offered only while the whole colour card is sold out.
 *
 * Laid out like QuickOrderModal: a bottom sheet on phones, a centred window on larger screens, portalled to
 * <body>, focus kept inside, Esc closes. After saving, the window says so itself.
 */
export function StockNotifyModal({
  open,
  onClose,
  product,
  sizes,
  allowAny,
  initialSize,
}: {
  open: boolean
  onClose: () => void
  product: { id: number; title: string; color?: string | null; image?: string | null }
  /** Sold-out sizes the shopper can wait for */
  sizes: string[]
  /** The whole card is sold out: "Будь-який" is offered (and is the only choice if no sizes are known) */
  allowAny: boolean
  /** Preselected size, e.g. the only sold-out one */
  initialSize?: string
}) {
  const t = useTranslations('StockNotify')
  const tPhone = useTranslations('Phone')
  const locale = useLocale()
  const [size, setSize] = useState<string | undefined>(undefined)
  const [sizeError, setSizeError] = useState('')
  const [phoneValue, setPhoneValue] = useState(UA_PHONE_PREFIX)
  const [phoneError, setPhoneError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ phone: string; size?: string } | null>(null)
  const submitting = useRef(false)
  const sizesRef = useRef<HTMLDivElement>(null)
  const phone = usePhoneMask(
    phoneValue,
    (next) => {
      setPhoneError('')
      setPhoneValue(next)
    },
    () => setPhoneError(tPhone('foreign')),
  )

  const panel = useModalFocus<HTMLDivElement>(open)

  // Esc closes, the page under the window does not scroll
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  // Fresh state on every open; the phone is kept (a second size should not cost retyping it).
  // Keyed by the sizes' text: the parent builds a new array on every render.
  const sizesKey = sizes.join('|')
  useEffect(() => {
    if (!open) return
    setError('')
    setSizeError('')
    setPhoneError('')
    setDone(null)
    setSize(initialSize ?? (allowAny && sizes.length === 0 ? ANY : sizes.length === 1 && !allowAny ? sizes[0] : undefined))
  }, [open, initialSize, allowAny, sizesKey])

  if (!open) return null

  const options = [...(allowAny ? [ANY] : []), ...sizes]
  const showSizes = options.length > 1

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting.current) return
    const sizeMissing = size === undefined
    const phoneWrong = !normalizeUaPhone(phoneValue)
    setSizeError(sizeMissing ? t('chooseSize') : '')
    setPhoneError(phoneWrong ? tPhone('invalid') : '')
    if (sizeMissing) {
      // A group of buttons cannot take focus: the first size does
      requestAnimationFrame(() => sizesRef.current?.querySelector<HTMLElement>('button')?.focus())
      return
    }
    if (phoneWrong) {
      focusFirstInvalid(panel.current)
      return
    }
    submitting.current = true
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/stock-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id, size: size || null, phone: phoneValue, locale }),
        signal: AbortSignal.timeout(20_000),
      })
      const data = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) throw new Error(data?.error || t('error'))
      setDone({ phone: phoneValue, size: size || undefined })
    } catch (err) {
      const network = err instanceof TypeError || (err instanceof DOMException && err.name === 'TimeoutError')
      setError(network ? t('network') : err instanceof Error && err.message ? err.message : t('error'))
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-notify-title"
    >
      <div
        ref={panel}
        className="relative max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-t-card bg-white px-5 pb-6 pt-3 shadow-xl sm:max-w-md sm:rounded-card sm:px-8 sm:pb-8 sm:pt-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab handle of the bottom sheet (phones) */}
        <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-brown/25 sm:hidden" />

        <button
          type="button"
          onClick={onClose}
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-brown transition-colors hover:bg-cream hover:text-ink sm:right-3 sm:top-3"
          aria-label={t('close')}
        >
          <X className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        </button>

        {done ? (
          <div className="py-2 text-center" role="status">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f4efeb] text-ink">
              <Check className="h-6 w-6" strokeWidth={1.75} aria-hidden />
            </span>
            <h2 id="stock-notify-title" className="mt-4 font-serif text-2xl text-ink-text">
              {t('done')}
            </h2>
            <p className="mx-auto mt-2 max-w-[340px] text-balance text-[15px] leading-6 text-brown">
              {done.size
                ? t('doneSize', { phone: done.phone, size: done.size })
                : t('doneAny', { phone: done.phone })}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 flex h-12 w-full items-center justify-center rounded-card bg-ink text-[15px] text-white transition-colors hover:bg-ink/90"
            >
              {t('continue')}
            </button>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit}>
            <h2 id="stock-notify-title" className="pr-10 font-serif text-2xl text-ink-text">
              {t('title')}
            </h2>
            <p className="mt-1 text-sm leading-6 text-brown">{t('subtitle')}</p>

            {/* Which product: the same line as in the quick order, without a price */}
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#f4efeb] p-3">
              <div className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-xl bg-placeholder/40">
                {product.image && (
                  <Image src={product.image} alt={product.title} fill quality={90} sizes="56px" className="object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="leading-5 text-ink">{shortProductTitle(product.title)}</p>
                {(product.color || (!showSizes && size)) && (
                  <p className="mt-0.5 text-brown">
                    {[product.color && colorLabel(product.color), !showSizes && size].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </div>

            {showSizes && (
              <fieldset className="mt-5">
                <legend className="mb-1.5 text-sm text-brown">
                  {t('size')}
                  <span className="text-ink" aria-hidden>
                    {' '}
                    *
                  </span>
                </legend>
                <div ref={sizesRef} className="flex flex-wrap gap-2">
                  {options.map((value) => (
                    <button
                      key={value || 'any'}
                      type="button"
                      onClick={() => {
                        setSize(value)
                        setSizeError('')
                      }}
                      aria-pressed={size === value}
                      className={cn(
                        // 36px capsule, 44px tap target, like the sizes on the product page
                        "relative flex h-9 min-w-9 items-center justify-center rounded-full border px-3 text-xs transition-colors before:absolute before:-inset-1 before:content-['']",
                        size === value ? 'border-ink bg-ink text-white' : 'border-[#a3a3a3] text-brown hover:border-ink',
                      )}
                    >
                      {value || t('anySize')}
                    </button>
                  ))}
                </div>
                {sizeError && (
                  <p role="alert" className="mt-1.5 text-[13px] text-destructive">
                    {sizeError}
                  </p>
                )}
              </fieldset>
            )}

            <FormField
              className="mt-5"
              label={t('phone')}
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              inputRef={phone.ref}
              value={phoneValue}
              onChange={phone.onChange}
              onBlur={() => {
                if (uaPhoneDigits(phoneValue) > 0 && !normalizeUaPhone(phoneValue)) setPhoneError(tPhone('invalid'))
              }}
              placeholder="+380 (__) ___ __ __"
              error={phoneError}
            />

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading || undefined}
              className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-card bg-ink text-[15px] text-white transition-colors enabled:hover:bg-ink/90 disabled:cursor-wait"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  {t('sending')}
                </>
              ) : error ? (
                t('retry')
              ) : (
                t('submit')
              )}
            </button>
            {error && (
              <p role="alert" className="mt-3 text-sm leading-6 text-destructive">
                {error}
              </p>
            )}
            <p className="mt-3 text-center text-xs leading-5 text-brown">
              {t.rich('privacy', {
                link: (chunks) => (
                  <Link href="/privacy" className="underline underline-offset-2 hover:no-underline">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}
