# Codebase guide: Mariya Underwear

Stack: **Next.js 15** (storefront) + **Payload CMS 3** (admin + API) + **PostgreSQL** (database) + **Cloudinary** (photos).
Payload runs inside the Next.js app, so the storefront, admin panel and API are a single deployable.

---

## Root files

| File | Purpose |
|------|---------|
| `next.config.mjs` | Next.js config: allowed image domains (Cloudinary), `/uk` → `/ua` redirects, `withNextIntl` + `withPayload` wrappers |
| `package.json` | Dependencies and scripts: `dev`, `build`, `start` (runs DB migrations before starting) |
| `scripts/start.sh` | Start script: `payload migrate` first, then `next start`. Railway deploy settings (this start command, builder Nixpacks, healthcheck `/ua` with 300 s timeout, restart on failure) live in the Railway dashboard for each environment, not in a file |
| `tsconfig.json` | TypeScript config, alias `@/` → `src/` |
| `.env` / `.env.example` | Environment variables (`.env` is not committed) |
| `docker-compose.yml` | Local PostgreSQL for development |
| `.github/workflows/backup.yml` | Nightly encrypted database backup, see [docs/BACKUP.md](docs/BACKUP.md) |

---

## `src/payload.config.ts`

Main Payload CMS config:
- registers all collections (Products, ProductModels, Categories, Materials, Orders, Promotions, Reviews, StockRequests, Media, Users) and the `Settings` global
- connects the PostgreSQL adapter (`DATABASE_URI`); schema `push` is on in dev and off in production, where only migrations change the schema
- connects Cloudinary for photo storage
- sets the admin language to Ukrainian
- registers the custom admin view and endpoint for the Torgsoft import

## `src/payload-types.ts`

Generated file with TypeScript types for all collections.
**Do not edit by hand.** Regenerate it with `npm run generate:types`.

---

## Collections `src/collections/`

A collection is a database table + access rules + admin fields.

- **`Products.ts`**: store products. Key fields: `title`, `slug` (auto-generated with transliteration), `sku`, `price`, `wholesalePrice` (admin-only), `active`, `showWhenInactive`, `category`, `materials`, `model`, `images`, `sizes[]` (`size`, `stock`), `colors`, `description`, `descriptionHtml`, `careHtml`, `sizeChartHtml`, `relatedProducts`.
  `active: false` hides the product from the catalog, search and sitemap; its page still opens by its link as «Знято з продажу» (no price, no buying, noindex) unless `showWhenInactive` is unticked (a product being prepared). Guests read only active products through the REST API; the storefront uses the local API (`lib/queries`), which strips `wholesalePrice` before products reach client components (`toShopProduct`).
- **`ProductModels.ts`**: a model groups several color cards of one product, which powers the color switcher on the product page.
- **`Categories.ts`**: product categories (`title`, `slug`, `image`).
- **`Materials.ts`**: fabric reference list (`title`, `slug`, `showOnHome`, `sortOrder`, `image`, `careText`: care advice shown over the home page card on hover, under it on touch screens). Products link to it (`materials`, hasMany); powers the material line on the product page, the catalog "Матеріал" filter and the fabric block on the home page. The Torgsoft import creates missing materials from the "Матеріал" column.
- **`Orders.ts`**: customer orders. Each line stores a snapshot of title, price, size, color and quantity (plus `regularPriceSnapshot` when bought on promotion). `totalPrice` is recalculated on the server. Orders can only be created by the server route `/api/order`.
- **`Promotions.ts`**: «Акції» (`title`, `active`, `percent`, `startsAt`/`endsAt` as calendar days in Kyiv, `appliesTo` all/selected, `categories`, `models`, `products`, `excludeProducts`). Admins only, reading too, so planned sales do not leak through the API. Products keep their regular price; the discount is calculated on read (`lib/pricing`).
- **`Reviews.ts`**: customer reviews (`status` pending/approved/rejected, `source` site/instagram/other, `showOnHome`, `authorName`, `product`, `rating`, `text`, `size`, `fit`, `screenshot`, `link`, `reply`). The public reads only approved ones. Site reviews come only through `/api/review`; Instagram ones are added by hand with a screenshot.
- **`StockRequests.ts`**: "Повідомити про наявність" (`status` waiting/notified/failed/expired, `product`, `size` (empty = any size), `phone`, `locale`, `notifiedAt`, `note`). Admins only. Created by `/api/stock-request` (or by hand); closed by the Products `afterChange` hook through `lib/stockNotify` when the size comes back.
- **`Media.ts`**: image library stored in Cloudinary. The database keeps only the filename and URL.
- **`Users.ts`**: CMS administrators with access to `/admin`. Customers do not register.

## Globals `src/globals/`

- **`Settings.ts`**: site-wide content, currently the "Delivery and payment" text shown on product pages.

## Custom admin `src/admin/`

- **`torgsoft-import/`**: a custom admin page and sidebar link for importing prices, per-size stock and materials from a Torgsoft Excel/CSV export. The server side lives in `lib/torgsoftImport.ts` and `lib/torgsoftImportEndpoint.ts`.
- **`help/`**: the «Довідка» page at `/admin/help` (sidebar: «Довідка → Як користуватися адмінкою»). It renders [docs/admin-guide.md](docs/admin-guide.md), the owner's guide to every admin feature, in Ukrainian. **Update the guide with every admin-facing change.** Login required (custom views are not protected by Payload on their own).

---

## Multilingual site (uk / pl / en)

- **URLs:** every storefront page lives under a language prefix: `/ua/…`, `/pl/…`, `/en/…`. Ukrainian uses `/ua` in the address, but the language code is `uk` everywhere (Payload, hreflang, `<html lang>`). Prefixes are defined in `src/i18n/routing.ts`; build paths with `localePath()`. `src/middleware.ts`: `/` → 307 (next-intl) to the `NEXT_LOCALE` cookie language (set by the switcher, kept for a year) → browser language → Ukrainian; any other unprefixed path (the pre-i18n addresses Google knows: `/catalog`, `/product/…`) → permanent 308 to the same page under `/ua`. `/uk/…` redirects to `/ua/…` (`next.config.mjs`). The middleware does not touch `/admin` and `/api`.
- **UI text:** `src/messages/{uk,pl,en}.json`. In components use `useTranslations('Ns')` / `getTranslations('Ns')`; keys are typed (`src/global.d.ts`), so a wrong key is a TS error. New text → add the key to all three files.
- **Links:** import `Link`, `useRouter`, `usePathname` from `@/i18n/navigation` (not `next/link`); they add the language prefix.
- **Content (Payload `localization`):** localized fields are title, color, description, specs, size chart, care (Products), title (Categories), alt (Media), title and care text (Materials; the title is unique per language). In the admin, the language is switched in the document header. Title is required only in Ukrainian (`src/lib/localization.ts`); an empty translation shows the Ukrainian value on the site (`fallbackLocale: 'uk'` in `lib/queries.ts`). The slug is shared by all languages.
- **Orders** (`api/order`) are saved, emailed to the manager and texted (SMS) in Ukrainian regardless of the site language; the colour from the cart is mapped back to its Ukrainian name. The errors shown to the customer and their confirmation email use their language (`locale` in the request body), and the manager's email names the site language when it is not Ukrainian. The same goes for the cooperation form.
- **Colours** are ordered by `lib/colors.ts` `COLOR_ORDER`, which lists each colour with its usual PL/EN names; add the translation there when a new colour gets one in the admin.
- **Legal texts** (`/oferta`, `/privacy`, `/delivery`) stay Ukrainian on every language (`lang="uk"` on the text, a note on /pl and /en).
- **Language list** is defined in two places, `src/i18n/routing.ts` and `localization` in `payload.config.ts`; change them together (+ a migration for the `_locales` enum).

## Storefront `src/app/(frontend)/[locale]/`

The public part of the site, one branch per language (see "Multilingual site" above). `api/*` routes, `globals.css` and the icons live outside `[locale]`.

- **`layout.tsx`**: shared layout (`<html lang={locale}>`, `NextIntlClientProvider`, Header with `LanguageSwitcher`, Footer, CartProvider) and site-wide SEO metadata (hreflang via `lib/seo.ts`, og:locale).
- **`page.tsx`**: home page: hero (store description as the only H1 in a small line, short phrase in large type, one photo of the newest model in stock with color swatches that switch it), trust row (delivery, payment, returns, made in Ukraine), "Новинки" slider, "Відгуки" (`HomeReviews`, right after the products; only reviews ticked `showOnHome`), fabric block (Materials with `showOnHome`, placeholders until any are marked), "Про бренд" (draft text in `Home.about1/about2` of the messages). Rendered on every request.
- **`catalog/page.tsx`**: catalog. `category` and `q` are filtered in Payload; size, color, material, "in stock only" (`stock=in`), price and sorting are applied in memory (`lib/catalog.ts`); orderable products always come before sold-out ones. «Бестселери» (`?bestseller=1`) and «Знижки» (`?sale=1`, products in stock on promotion now) are sections beside the categories (`CatalogSection`); their chips show only while they have products; «Бестселери» is also in the header menu, «Знижки» is not. Search: a field next to the category chips (`CatalogSearch`) filters the grid as you type (debounced `?q=` without a page reload); on /catalog the header's search icon focuses it. No matches → in-stock suggestions.
- **`product/[slug]/page.tsx`**: product page. Rendered on every request (no ISR: a cached copy showed old prices when a promotion started or ended), `generateMetadata`, canonical URL + hreflang and JSON-LD `Product` markup.
- **`cart/page.tsx`**: cart and checkout.
- **`api/search/route.ts`**: `GET ?q=` live results for the header search panel (short title, price, colour, thumbnail, stock; in-stock suggestions when nothing matches). Same matching as `/catalog?q=`.
- **`order/[token]/page.tsx`**: "order accepted" page (number, what happens next, order lines, details and totals on a warm panel). Opens only with a valid signed token, so order numbers cannot be walked through; noindex, no referrer. Delivery is read back from `comment` ("city | branch | comment") until orders get delivery fields.
- **`p/[id]/page.tsx`**: short product address for the back-in-stock SMS (`/ua/p/123` → the product page in that language; hidden or deleted product → 404).
- **`api/stock-request/route.ts`**: "Повідомити про наявність" from the product page: `{ productId, size | null, phone, locale }`. Accepts only a sold-out size (or `null` while the whole card is sold out), normalizes the phone, rate-limits by IP, has the hidden `website` bot field, and does not duplicate a waiting request.
- **`api/order/route.ts`**: order endpoint. Validates input, rate-limits by IP, re-reads prices (with promotions) and stock from the database, saves the order and emails the owner. If a price is now higher than the one in the cart (a promotion ended), it answers 409 with the current `prices` instead of charging more; the cart and the quick order show them and the shopper sends the order again. Repeat-safe: the checkout sends an `orderKey` with every retry and `lib/idempotency` returns the already created order instead of a second one (in memory, 30 min). Both the checkout and the quick order send through `lib/submitOrder` (timeout, error texts, order key) and mask the phone with `hooks/usePhoneMask`; the checkout keeps a draft of the form in sessionStorage so a reload or the error screen does not lose it. The checkout locks the button while sending, waits up to 30 s and on failure shows the error under the button with a retry, keeping the form. The answer carries a signed `token` (`lib/orderToken`: id + expiry + HMAC with `PAYLOAD_SECRET`, 30 days); the cart then opens `/order/<token>`, and the customer's email links to it.
- **`api/review/route.ts`**: review endpoint for the product page form: validates, rate-limits by IP, drops bots through a hidden `website` field, saves the review as `pending` and emails the owner a link to it in the admin (in Ukrainian; errors in the visitor's language). Reviews are stored as written, not translated; the fit answer is a key (`small`/`fits`/`large`) shown as `Reviews.fit.*`.
- **`contacts`, `cooperation`, `delivery`, `oferta`, `privacy`**: info pages. The offer, the privacy policy and the delivery terms are Ukrainian only (the binding edition): on /pl and /en their titles are translated and a note says the text is in Ukrainian.
- **`not-found.tsx`, `[...rest]/page.tsx`, `error.tsx`**: localized 404 and error screens.
- **`src/app/robots.ts`, `src/app/sitemap.ts`**: `robots.txt` and `sitemap.xml` (every page in every language with hreflang). Outside production (`lib/siteEnv.ts`: staging, local dev) `robots.txt` is `Disallow: /` and every response carries `X-Robots-Tag: noindex` (`next.config.mjs`). Everywhere, responses also carry `X-Frame-Options: SAMEORIGIN` and `Referrer-Policy: strict-origin-when-cross-origin` (same file).

## Payload `src/app/(payload)/`

Standard Payload files that mount the admin UI and API into Next.js. Rarely edited.

| File | Purpose |
|------|---------|
| `admin/[[...segments]]/page.tsx` | Renders the Payload admin UI at `/admin` |
| `api/[...slug]/route.ts` | Payload REST API |
| `api/graphql/route.ts` | GraphQL API |
| `layout.tsx` | Layout for the admin (separate from the storefront) |

---

## Components `src/components/`

- **`shop/`**: storefront components: `Header`, `LanguageSwitcher` (UA · PL · EN: in the header on desktop, in the burger menu on phones), `MobileMenu`, `Footer`, `ProductCard`, `ProductDetails` (gallery, size/color selection, add to cart), `ProductDescription`, `SizeChart`, `QuickOrderModal`, `QuantityStepper` (the − 1 + capsule shared by the product page and the cart), `StockNotifyModal` ("Повідомити про наявність": built like the quick order; sold-out sizes as chips, "Будь-який" only while the whole card is sold out, phone mask; opened from the line under the sizes or the button under "Немає в наявності"), `QuickOrderModal` ("Купити в 1 клік": bottom sheet on phones, product line as in the cart, phone mask, success state with the order number; sends through `lib/submitOrder`), `CartPage` (cart as a list of rows, summary panel, consent checked on click; empty state waits for `useCart().ready`; checkout: numbered steps, rounded labelled fields, phone mask `+380 (67) 123 45 67` from `lib/phone` `formatUaPhoneInput`, soft Cyrillic hint for names, "Ваше замовлення" panel, collapsed to one line on phones), `FormField` (label above a rounded input, hint or error under it; also used by `CooperationForm`), `ScrollToTop`.
- **`shop/LegalPage.tsx`** + **`shop/LegalToc.tsx`**: layout of the offer and privacy pages: breadcrumbs, title, «Редакція від …», text column of ~70 letters, numbered sections; the contents are sticky on the right on desktop and highlight the section being read.
- **`shop/Price.tsx`**: `Price` (current price, the regular one crossed out on promotion, both named for screen readers) and `DiscountBadge` («−20%»).
- **`shop/Breadcrumbs.tsx`**: «Головна / …» trail above page titles (catalog, contacts, cooperation, legal pages).
- **`shop/HeaderSearch.tsx`**: search panel dropped over the page from the header icon (not on /catalog): live results from `/api/search`, "Усі результати" to the catalog; Esc, a click outside or navigation close it.
- **`shop/JsonLd.tsx`**: structured data for Google: `JsonLd` (escaped script tag), `storeLd` (store + site search, home page), `breadcrumbsLd` (category and product pages).
- **`shop/catalog/`**: `CatalogFilters` (sticky sidebar on desktop: size and colour as round buttons, an "in stock only" switch, the price range hidden while every product costs the same).
- **`shop/home/`**: `HeroSection` (first screen in three layouts: a — text + one photo, default; b — two photos; c — banner on the studio backdrop colour; search moved to the header's search icon), `HeroVariantSwitch` (client demo only: `/?hero=a|b|c` shows a floating switch; remove with the unused layouts once one is chosen), `TrustStrip` (store promises under the hero; keep in sync with `/delivery` and the checkout), `ProductSlider`, `ArrowButton`.
- **`shop/reviews/`**: `ProductReviews` (the "Відгуки" section of the product page: average, fit summary, list 3 at a time, form closed until asked for, `ReviewForm`), `ReviewCard` (screenshot opens in `PhotoLightbox`), `Stars`. A review is shown on every colour card of its model. `shop/home/HomeReviews` is the home page block (`ProductSlider perView={3}`: three to a desktop row, sideways scroll on phones; product footer with photo; link to the pinned Instagram stories `CONTACTS.instagramReviews`).
- **`ui/button.tsx`**: base button with style variants (CVA).

## Hooks `src/hooks/`

- **`useCart.tsx`**: cart state (items, quantity, total), persisted in `localStorage`.

## Libraries `src/lib/`

| File | Purpose |
|------|---------|
| `queries.ts` | All database queries through the Payload Local API (products, categories, color variants, settings). `getNonEmptyCategories` feeds the menu, catalog chips and sitemap, so empty categories stay hidden |
| `pricing.ts` | The only place discounts are calculated. `withDiscount(product, promotions)` returns a `ShopProduct`: `price` is what the shopper pays, `oldPrice`/`discountPercent` are set only on promotion and only for a product in stock (select `sizes` too). Promotions do not add up, the largest percent wins; whole hryvnias; days in Kyiv. `lib/queries` applies it to every product it returns; code that reads products from Payload directly and shows or charges a price must call it itself (`api/order`, `api/stock`) |
| `promotions.ts` | `findRunningPromotions`: promotions that apply today. Throws on a DB error (orders); the storefront falls back to regular prices (`lib/queries`) |
| `productText.ts` | Tidies product HTML from the admin on the server: description subheadings (short paragraphs without a full stop) become `<h2>`, hyphens become dashes, the characteristics table loses inline styles and multi-paragraph cells become one line; `specValue`/`paragraphs` feed the composition and care in the block under the buy button |
| `colors.ts` | `COLOR_ORDER`: the one colour order for hero swatches, the catalog colour filter and the product page switch; add new colours here |
| `stock.ts` | Stock rules (`isSizeAvailable`, `isProductInStock`: an empty stock is 0) and size order (`compareSizes`, `SIZE_ORDER`) |
| `stockNotify.ts` | Back-in-stock SMS: `restockedSizes` (Products `afterChange`), `notifyRestock` (one SMS per phone, closes the requests, 90-day expiry; detached from the save), `backInStockText` (≤70 characters, uk/pl/en). Outside production only numbers in `SMS_TEST_PHONES` get the SMS |
| `catalog.ts` | In-memory catalog filters and facets; `availableFirst` puts orderable products ahead of sold-out ones (catalog and home) |
| `media.ts` | `getMediaUrl`: builds a Cloudinary URL from a Media object |
| `payload.ts` | Payload initialization for server code (Local API) |
| `cloudinaryAdapter.ts` | Custom Payload storage adapter that uploads files to Cloudinary. Outside production: uploads go to `olga-shop-dev`, deleting keeps the file (the account is shared with production) |
| `siteEnv.ts` | `isProductionSite()`: true only when `NEXT_PUBLIC_SERVER_URL` is `mariyaunderwear.com` |
| `slug.ts` | Slug generation with Cyrillic transliteration |
| `torgsoftImport.ts` | Parses and applies a Torgsoft export |
| `torgsoftImportEndpoint.ts` | `POST /api/torgsoft-import` (admins only) |
| `mcpEndpoints.ts` | `GET /api/mcp/products`, `GET /api/mcp/orders`: read-only data without customer details for the owner's MCP server (the separate `olga_mcp` project). Bearer `MCP_READ_TOKEN`; unset → 404 |
| `reviews.ts` | Review helpers shared by server and client: `FIT_LABELS` (Ukrainian, for the admin and email), `FITS`, `summarizeReviews` (average, fit majority), `toReviewView` (plain data for client cards; date in the page language) |
| `seo.ts` | `alternates()`: canonical + hreflang for a page that exists in every language |
| `utils.ts` | `formatPrice(value, currency)` (hryvnias; currency label from `t('Common.currency')`), `cn` (class merging) |

## Migrations `src/migrations/`

SQL migrations run by `payload migrate` when the server starts on Railway. In production they are the only thing that changes the schema. Recent ones are written by hand because the Payload generator produced destructive SQL from a drifted snapshot. Verify any generated migration against the real production schema before applying it. `index.ts` is the registry Payload uses to know which migrations have run.

## Types `src/types/`

- **`shop.ts`**: frontend types (`CartItem`, etc.) that Payload does not generate.

---

## Data flow

```
Customer opens /ua/catalog
        ↓
catalog/page.tsx (Server Component)
        ↓
queries.ts → getProducts({ locale })
        ↓
Payload Local API → PostgreSQL
        ↓
Returns Product[]
        ↓
ProductCard.tsx renders the cards
        ↓
media.ts → getMediaUrl() builds the Cloudinary URL
        ↓
next/image loads the photo from Cloudinary
```

## Deploy

```
git push github master
        ↓
Railway sees the new commit
        ↓
Runs the build: next build
        ↓
Runs start: sh scripts/start.sh
        ├── payload migrate (creates/updates tables in Railway PostgreSQL)
        └── next start (starts the server)
```
