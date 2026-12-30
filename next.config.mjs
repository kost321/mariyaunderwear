import { withPayload } from '@payloadcms/next/withPayload'
import { withSentryConfig } from '@sentry/nextjs/config'
import createNextIntlPlugin from 'next-intl/plugin'
import { productRedirects } from './product-redirects.mjs'

// Підключає src/i18n/request.ts (мова + словник для кожного запиту).
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

// Same check as src/lib/siteEnv.ts: only the copy on the shop's domain may be indexed.
const isProductionSite = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SERVER_URL ?? '').hostname === 'mariyaunderwear.com'
  } catch {
    return false
  }
})()

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Every response: no framing by other sites (clickjacking), only the domain in the referrer of outgoing links
  // (the order page asks for no referrer at all in its own metadata).
  // Staging and local dev also say noindex, in case a link to them is found despite robots.txt.
  async headers() {
    const headers = [
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ]
    if (!isProductionSite) headers.push({ key: 'X-Robots-Tag', value: 'noindex, nofollow' })
    return [{ source: '/:path*', headers }]
  },
  // Allowed next/image domains, redirects, headers, etc. are configured here.
  // Ukrainian lives at /ua (language code uk). If someone types /uk/… out of
  // habit, send them to /ua/…
  async redirects() {
    return [
      { source: '/uk', destination: '/ua', permanent: true },
      { source: '/uk/:path*', destination: '/ua/:path*', permanent: true },
      // Old product addresses, with and without a language: one hop to the current page
      ...Object.entries(productRedirects).flatMap(([from, to]) => [
        { source: `/product/${from}`, destination: `/ua/product/${to}`, permanent: true },
        { source: `/:lang(ua|pl|en)/product/${from}`, destination: `/:lang/product/${to}`, permanent: true },
      ]),
    ]
  },
  images: {
    // 1600 matches the Cloudinary originals, 2400 is for the home banner (2360px) on high-density screens;
    // 90 is the photo quality (default is 75), 85 is for thumbnails.
    deviceSizes: [640, 750, 828, 1080, 1200, 1600, 2400],
    qualities: [75, 85, 90],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
}

// withPayload wraps the Next config so the Payload server part
// (admin UI, API, bundling) builds correctly inside Next.js.
export default withSentryConfig(withPayload(withNextIntl(nextConfig)), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  telemetry: false,
  // Only error reports are used (no tracesSampleRate, no Replay): drop the tracing code and the SDK's
  // debug logging from the bundle every page loads.
  bundleSizeOptimizations: {
    excludeTracing: true,
    excludeDebugStatements: true,
  },
  // Source maps are produced only when they can be uploaded, and are never served to visitors.
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
    deleteSourcemapsAfterUpload: true,
  },
})
