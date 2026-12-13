'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react'
import type { CatalogFacets, CatalogParams } from '@/lib/catalog'
import { cn, colorLabel, isLightColor } from '@/lib/utils'

/**
 * Updates the catalog query params without scrolling the page. next/navigation (not @/i18n/navigation):
 * the pathname already carries the language prefix (/pl/catalog), so it is reused as is.
 */
function useUpdateParams() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()

  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    const qs = next.toString()
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }))
  }

  return { update, pending }
}

const toggle = (values: string[], value: string) =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value]

function Section({
  title,
  defaultOpen = false,
  children,
}: {
  title: string
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-brown/15 py-5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="-my-3 flex w-full items-center justify-between py-3 text-sm text-brown"
      >
        {title}
        <ChevronRight className={cn('h-4 w-4 text-ink transition-transform', open && '-rotate-90')} strokeWidth={1.5} />
      </button>
      {open && <div className="mt-4">{children}</div>}
    </div>
  )
}

const blockClass = 'border-b border-brown/15 py-5'
const blockTitle = 'text-sm text-brown'

/**
 * Left filter panel: size, bra size, colour, "in stock only", material, price. On mobile it expands with a button;
 * on desktop it stays in view while the grid scrolls (sticky).
 */
export function FilterPanel({ params, facets }: { params: CatalogParams; facets: CatalogFacets }) {
  const t = useTranslations('Filters')
  const { update, pending } = useUpdateParams()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [min, setMin] = useState(params.min?.toString() ?? '')
  const [max, setMax] = useState(params.max?.toString() ?? '')

  const activeCount =
    params.sizes.length + params.colors.length + params.materials.length + (params.inStockOnly ? 1 : 0) + (params.min || params.max ? 1 : 0)
  // One price for every product: a "from 790 to 790" range filters nothing. Kept while a range is applied, so it can be cleared.
  const showPrice = facets.priceMin < facets.priceMax || Boolean(params.min || params.max)
  const selectedColors = facets.colors.filter((c) => params.colors.includes(c.name))
  // Bra sizes (75B) apart from S–XL: mixed in one list they read as a mistake. A block without sizes is not shown.
  const sizeBlocks = [
    { id: 'filter-size', title: t('size'), sizes: facets.sizes },
    { id: 'filter-bra-size', title: t('braSize'), sizes: facets.braSizes },
  ].filter((block) => block.sizes.length > 0)

  return (
    <aside className={cn('transition-opacity lg:sticky lg:top-8', pending && 'opacity-60')}>
      {/* Mobile: a capsule that unfolds the filters in place (an arrow read as a link to another page) */}
      <button
        type="button"
        onClick={() => setMobileOpen((o) => !o)}
        aria-expanded={mobileOpen}
        aria-controls="catalog-filters"
        className={cn(
          'flex h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors lg:hidden',
          mobileOpen || activeCount > 0 ? 'border-ink text-ink' : 'border-brown/40 text-brown',
        )}
      >
        <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        {t('title')}
        {activeCount > 0 && ` (${activeCount})`}
      </button>
      {/* Desktop: the panel is always open, so this is just its heading, in the sans like the rest of the sidebar */}
      <p className="hidden text-base text-ink lg:block">
        {t('title')}
        {activeCount > 0 && <span className="text-brown"> ({activeCount})</span>}
      </p>

      <div id="catalog-filters" className={cn('mt-1 lg:block', mobileOpen ? 'block' : 'hidden')}>
        {sizeBlocks.map(({ id, title, sizes }) => (
          <div key={id} role="group" aria-labelledby={id} className={blockClass}>
            <p id={id} className={blockTitle}>
              {title}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {sizes.map((size) => {
                const on = params.sizes.includes(size)
                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={on}
                    onClick={() => update({ size: toggle(params.sizes, size).join(',') || undefined })}
                    className={cn(
                      'flex h-10 min-w-10 items-center justify-center rounded-full border px-3 text-sm transition-colors',
                      on ? 'border-ink bg-ink text-white' : 'border-[#a3a3a3] text-brown hover:border-ink',
                    )}
                  >
                    {size}
                  </button>
                )
              })}
            </div>
          </div>
        ))}

        {/* Colours: round swatches like the sizes, the selected ones ringed and named next to the title */}
        {facets.colors.length > 0 && (
          <div className={blockClass}>
            <p className={blockTitle}>
              {t('color')}
              {selectedColors.length > 0 && (
                <span className="text-ink">: {selectedColors.map((c) => colorLabel(c.name).toLowerCase()).join(', ')}</span>
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {facets.colors.map((color) => {
                const on = params.colors.includes(color.name)
                return (
                  <button
                    key={color.name}
                    type="button"
                    aria-pressed={on}
                    aria-label={colorLabel(color.name)}
                    title={colorLabel(color.name)}
                    onClick={() => update({ color: toggle(params.colors, color.name).join(',') || undefined })}
                    className={cn(
                      "relative h-8 w-8 rounded-full border transition-transform before:absolute before:-inset-1.5 before:rounded-full before:content-['']",
                      isLightColor(color.hex) || !color.hex ? 'border-brown/40' : 'border-transparent',
                      on ? 'ring-1 ring-ink ring-offset-2' : 'hover:scale-110',
                    )}
                    style={{ backgroundColor: color.hex ?? '#ddd' }}
                  />
                )
              })}
            </div>
          </div>
        )}

        {/*
          One switch instead of "in stock / not in stock" checkboxes: nobody filters for what cannot be bought.
          Sold-out products are still listed after the available ones, with a badge on the card.
        */}
        <div className={blockClass}>
          <button
            type="button"
            role="switch"
            aria-checked={params.inStockOnly}
            onClick={() => update({ stock: params.inStockOnly ? undefined : 'in' })}
            className="-my-2.5 flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm text-brown"
          >
            <span>
              {t('inStockOnly')} <span className="text-brown">({facets.inStock})</span>
            </span>
            <span
              aria-hidden
              className={cn(
                'relative h-6 w-10 shrink-0 rounded-full transition-colors',
                params.inStockOnly ? 'bg-ink' : 'bg-brown/25',
              )}
            >
              <span
                className={cn(
                  'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
                  params.inStockOnly && 'translate-x-4',
                )}
              />
            </span>
          </button>
        </div>

        {facets.materials.length > 0 && (
          <Section title={t('material')} defaultOpen={params.materials.length > 0}>
            <ul className="flex flex-col gap-3">
              {facets.materials.map((material) => (
                <li key={material.slug}>
                  <label className="flex cursor-pointer items-center gap-3 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={params.materials.includes(material.slug)}
                      onChange={() =>
                        update({ material: toggle(params.materials, material.slug).join(',') || undefined })
                      }
                      className="h-[22px] w-[22px] shrink-0 appearance-none rounded-md border border-[#a3a3a3] bg-white checked:border-ink checked:bg-ink"
                    />
                    {material.title}
                  </label>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {showPrice && (
          <Section title={t('price')} defaultOpen={Boolean(params.min || params.max)}>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                update({ min: min || undefined, max: max || undefined })
              }}
            >
              {[
                { value: min, set: setMin, placeholder: t('fromValue', { value: facets.priceMin }), label: t('priceFrom') },
                { value: max, set: setMax, placeholder: t('toValue', { value: facets.priceMax }), label: t('priceTo') },
              ].map((f) => (
                <input
                  key={f.label}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={f.value}
                  onChange={(e) => f.set(e.target.value)}
                  placeholder={f.placeholder}
                  aria-label={f.label}
                  className="h-10 w-full min-w-0 rounded-full border border-[#a3a3a3] px-4 text-xs text-ink placeholder:text-brown/50 focus:border-ink focus:outline-none"
                />
              ))}
              <button type="submit" className="h-10 shrink-0 rounded-full bg-ink px-4 text-xs text-white transition-colors hover:bg-ink/90">
                {t('apply')}
              </button>
            </form>
          </Section>
        )}

        {activeCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setMin('')
              setMax('')
              update({ size: undefined, color: undefined, material: undefined, stock: undefined, min: undefined, max: undefined })
            }}
            className="mt-4 text-xs text-brown underline-offset-4 hover:underline"
          >
            {t('reset')}
          </button>
        )}
      </div>
    </aside>
  )
}

const SORT_OPTIONS: CatalogParams['sort'][] = ['new', 'price-asc', 'price-desc']

/** Sorting in the design's style: "Sort(-)" and the options under it. */
export function SortSelect({ value }: { value: CatalogParams['sort'] }) {
  const t = useTranslations('Filters')
  const { update } = useUpdateParams()
  return (
    <label className="flex items-center gap-2 text-sm text-ink">
      <span className="hidden sm:inline">{t('sort')}</span>
      {/* The visible "Сортування" is hidden on phones, so the select carries its own name for screen readers */}
      <select
        value={value}
        aria-label={t('sort')}
        onChange={(e) => update({ sort: e.target.value === 'new' ? undefined : e.target.value })}
        className="-my-3 cursor-pointer rounded-md bg-transparent py-3 text-sm text-brown"
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o} value={o}>
            {t(`sortOptions.${o}`)}
          </option>
        ))}
      </select>
    </label>
  )
}

/**
 * Catalog search field next to the category chips. The grid filters as you type: the query goes into
 * the URL (?q=…) after a short pause and the server re-renders the list without a page reload, so
 * filters, sorting and links keep working with it. The header's search icon focuses this field on /catalog.
 */
export function CatalogSearch({ value }: { value?: string }) {
  const t = useTranslations('Filters')
  const { update, pending } = useUpdateParams()
  const [q, setQ] = useState(value ?? '')
  const field = useRef<HTMLInputElement>(null)
  const sent = useRef(value ?? '')

  // The query changed from outside (a link, the back button): show it, unless the shopper is typing
  useEffect(() => {
    if (document.activeElement !== field.current) setQ(value ?? '')
    sent.current = value ?? ''
  }, [value])

  useEffect(() => {
    const next = q.trim()
    if (next === sent.current) return
    const timer = setTimeout(() => {
      sent.current = next
      update({ q: next || undefined })
    }, 300)
    return () => clearTimeout(timer)
    // update is recreated on each render; the query is the only trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  return (
    <form
      role="search"
      className="relative w-full lg:w-[280px] lg:shrink-0"
      onSubmit={(e) => {
        e.preventDefault()
        sent.current = q.trim()
        update({ q: q.trim() || undefined })
        field.current?.blur()
      }}
    >
      <Search
        className={cn('absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-brown transition-opacity', pending && 'opacity-50')}
        strokeWidth={1.5}
        aria-hidden
      />
      <input
        ref={field}
        id="catalog-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('search')}
        aria-label={t('searchLabel')}
        autoComplete="off"
        className="h-11 w-full rounded-full border border-brown/30 bg-white pl-10 lg:h-10 pr-10 text-sm text-ink placeholder:text-brown/70 focus:border-ink focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {q && (
        <button
          type="button"
          onClick={() => {
            setQ('')
            field.current?.focus()
          }}
          aria-label={t('clearSearch')}
          className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-brown before:absolute before:-inset-2 before:content-[''] hover:bg-cream"
        >
          <X className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        </button>
      )}
    </form>
  )
}
