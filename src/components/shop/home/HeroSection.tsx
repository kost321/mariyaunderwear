'use client'

import { useRef, useState } from 'react'
import Image, { getImageProps } from 'next/image'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

// Ready-made artwork (the sewn label is part of the picture), so it is never cropped: each banner has its own
// file for phones (1062x1328) and for wider screens (2360x944). Alt texts: Home.heroBanners.* in src/messages.
const BANNERS = [
  { key: 'flowers', phone: '/home/banner-flowers-phone.jpg', wide: '/home/banner-flowers-wide.jpg' },
  { key: 'lace', phone: '/home/banner-lace-phone.jpg', wide: '/home/banner-lace-wide.jpg' },
  { key: 'blue', phone: '/home/banner-blue-phone.jpg', wide: '/home/banner-blue-wide.jpg' },
] as const

/** The browser downloads only the file that matches the screen width. */
function BannerPicture({ phone, wide, alt, first }: { phone: string; wide: string; alt: string; first: boolean }) {
  const common = { alt, quality: 90, loading: first ? ('eager' as const) : ('lazy' as const) }
  const { props: wideProps } = getImageProps({
    ...common,
    src: wide,
    width: 2360,
    height: 944,
    sizes: '(max-width: 1280px) 100vw, 1180px',
  })
  const { props: phoneProps } = getImageProps({
    ...common,
    src: phone,
    width: 1062,
    height: 1328,
    sizes: '100vw',
    fetchPriority: first ? 'high' : undefined,
  })
  return (
    <picture className="w-full shrink-0 snap-center overflow-hidden rounded-card">
      <source media="(min-width: 640px)" srcSet={wideProps.srcSet} sizes={wideProps.sizes} width={2360} height={944} />
      <img {...phoneProps} className="h-auto w-full" />
    </picture>
  )
}

/**
 * Sits on the part of the picture the artwork leaves free: the fabric under the label on phones, the left side on
 * wider screens (narrower on small tablets, where it would reach the label). White, because the lace banner is dark there.
 */
function CatalogButton() {
  const t = useTranslations('Home')
  return (
    <Link
      href="/catalog"
      className="absolute bottom-7 left-1/2 flex h-11 w-[265px] -translate-x-1/2 items-center justify-between rounded-card bg-white pl-7 pr-5 text-base text-ink shadow-[0_2px_8px_rgba(64,56,52,0.25)] transition-[background-color,transform] duration-150 ease-out hover:bg-cream active:scale-[0.97] sm:bottom-6 sm:left-6 sm:w-[220px] sm:translate-x-0 sm:pl-5 sm:pr-4 lg:bottom-10 lg:left-10 lg:w-[265px] lg:pl-7 lg:pr-5"
    >
      {t('toCatalog')}
      <Image src="/brand/arrow-long.svg" alt="" width={49} height={14} className="-scale-x-100" />
    </Link>
  )
}

/**
 * First screen: the banner with the catalog button on it and one line under it, the page's only H1.
 * Banners are switched by swiping or with the dots, never on their own (DESIGN.md: no autoplaying carousels).
 */
export function HeroSection() {
  const t = useTranslations('Home')
  const track = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  const show = (i: number) => {
    const el = track.current
    const slide = el?.children[i] as HTMLElement | undefined
    if (el && slide) el.scrollTo({ left: slide.offsetLeft })
  }

  return (
    <section>
      <div className="relative">
        <div
          ref={track}
          role="group"
          aria-label={t('heroBanners.label')}
          tabIndex={0}
          onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="relative flex snap-x snap-mandatory overflow-x-auto rounded-card [scrollbar-width:none] motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden"
        >
          {BANNERS.map((b, i) => (
            <BannerPicture key={b.key} phone={b.phone} wide={b.wide} alt={t(`heroBanners.${b.key}`)} first={i === 0} />
          ))}
        </div>
        <CatalogButton />
      </div>

      {/* Phones: dots centred right under the picture (next to the h1 they would break it into two lines) */}
      <div className="flex flex-col-reverse sm:mt-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 lg:mt-7">
        <h1 className="text-balance text-center font-serif text-[26px] leading-8 text-ink-text sm:text-left lg:text-[36px] lg:leading-[44px]">
          {t('heroH1')}
        </h1>
        {/* 44px tap targets around small dots; the negative margin lines the last dot up with the picture's edge */}
        <div className="flex shrink-0 self-center sm:-mr-4">
          {BANNERS.map((b, i) => (
            <button
              key={b.key}
              type="button"
              onClick={() => show(i)}
              aria-label={t('heroBanners.show', { number: i + 1 })}
              aria-current={i === active}
              className="flex h-11 w-11 items-center justify-center"
            >
              <span className={cn('h-2.5 w-2.5 rounded-full border border-ink transition-colors', i === active && 'bg-ink')} />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
