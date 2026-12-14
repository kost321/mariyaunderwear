import { createHash, timingSafeEqual } from 'node:crypto'
import type { Endpoint, PayloadRequest, Where } from 'payload'

/**
 * Read-only API for the owner's MCP server (the separate olga_mcp project: questions about stock and
 * sales asked in Claude):
 *   GET /api/mcp/products?page=
 *   GET /api/mcp/orders?page=&status=&from=&to=   (from/to: ISO date-times, both inclusive)
 *   GET /api/mcp/stock-requests?page=&status=      («Повідомити про наявність»: what shoppers wait for)
 *
 * Access is by `Authorization: Bearer <MCP_READ_TOKEN>`, not by a Payload API key: every CMS user may
 * change and delete everything, so a key would give Claude the same rights. While the variable is unset the
 * endpoints answer 404.
 * The answers never contain customer data (name, phone, email, comment, TTN; a stock request comes without its
 * phone) or the wholesale price:
 * the fields are listed one by one below, so a new collection field does not leak by itself.
 */
const PAGE_SIZE = 200
const MIN_TOKEN_LENGTH = 32
const ORDER_STATUSES = ['new', 'processing', 'completed', 'cancelled']
const STOCK_REQUEST_STATUSES = ['waiting', 'notified', 'failed', 'expired']

const sha256 = (value: string) => createHash('sha256').update(value).digest()

/** The refusal to send, or null when the token is right. */
function refuse(req: PayloadRequest): Response | null {
  const expected = process.env.MCP_READ_TOKEN
  if (!expected || expected.length < MIN_TOKEN_LENGTH) {
    return Response.json({ message: 'Not found' }, { status: 404 })
  }
  const given = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''
  // Hashes have equal length, which timingSafeEqual requires
  return timingSafeEqual(sha256(given), sha256(expected))
    ? null
    : Response.json({ message: 'Unauthorized' }, { status: 401 })
}

const badRequest = (message: string) => Response.json({ message }, { status: 400 })

/** Page number from the query, or null when it is not a positive integer. */
function pageOf(params: URLSearchParams): number | null {
  const page = Number(params.get('page') ?? 1)
  return Number.isSafeInteger(page) && page > 0 ? page : null
}

const paramsOf = (req: PayloadRequest) => new URL(req.url ?? '', 'http://localhost').searchParams

const noStore = { headers: { 'Cache-Control': 'no-store' } }

const products: Endpoint = {
  path: '/mcp/products',
  method: 'get',
  handler: async (req) => {
    const refusal = refuse(req)
    if (refusal) return refusal
    const page = pageOf(paramsOf(req))
    if (!page) return badRequest('Invalid page')

    const result = await req.payload.find({
      collection: 'products',
      locale: 'uk',
      depth: 1,
      limit: PAGE_SIZE,
      page,
      sort: 'id',
      select: { title: true, sku: true, price: true, active: true, category: true, colorName: true, sizes: true },
    })
    return Response.json(
      {
        docs: result.docs.map((p) => ({
          id: p.id,
          title: p.title ?? '',
          sku: p.sku ?? null,
          category: typeof p.category === 'object' ? (p.category?.title ?? null) : null,
          color: p.colorName ?? null,
          price: p.price,
          active: Boolean(p.active),
          // Empty stock = not in stock, as on the site (lib/stock)
          sizes: (p.sizes ?? []).map((s) => ({ size: s.value, stock: s.stock ?? 0 })),
        })),
        hasNextPage: result.hasNextPage,
      },
      noStore,
    )
  },
}

const orders: Endpoint = {
  path: '/mcp/orders',
  method: 'get',
  handler: async (req) => {
    const refusal = refuse(req)
    if (refusal) return refusal
    const params = paramsOf(req)
    const page = pageOf(params)
    if (!page) return badRequest('Invalid page')

    const and: Where[] = []
    const status = params.get('status')
    if (status) {
      if (!ORDER_STATUSES.includes(status)) return badRequest('Invalid status')
      and.push({ status: { equals: status } })
    }
    for (const [name, operator] of [
      ['from', 'greater_than_equal'],
      ['to', 'less_than_equal'],
    ] as const) {
      const value = params.get(name)
      if (!value) continue
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return badRequest(`Invalid ${name}`)
      and.push({ createdAt: { [operator]: date.toISOString() } })
    }

    const result = await req.payload.find({
      collection: 'orders',
      where: { and },
      depth: 0,
      limit: PAGE_SIZE,
      page,
      // id as the second key keeps the pages stable when two orders share a timestamp
      sort: ['-createdAt', '-id'],
      select: { status: true, paymentReceived: true, totalPrice: true, createdAt: true, products: true },
    })
    return Response.json(
      {
        docs: result.docs.map((o) => ({
          id: o.id,
          status: o.status,
          paid: Boolean(o.paymentReceived),
          createdAt: o.createdAt,
          total: o.totalPrice ?? 0,
          items: (o.products ?? []).map((line) => ({
            productId: (typeof line.product === 'object' ? line.product?.id : line.product) ?? null,
            title: line.titleSnapshot ?? '',
            size: line.size ?? null,
            color: line.color ?? null,
            quantity: line.quantity,
            price: line.priceSnapshot,
          })),
        })),
        hasNextPage: result.hasNextPage,
      },
      noStore,
    )
  },
}

const stockRequests: Endpoint = {
  path: '/mcp/stock-requests',
  method: 'get',
  handler: async (req) => {
    const refusal = refuse(req)
    if (refusal) return refusal
    const params = paramsOf(req)
    const page = pageOf(params)
    if (!page) return badRequest('Invalid page')
    const status = params.get('status')
    if (status && !STOCK_REQUEST_STATUSES.includes(status)) return badRequest('Invalid status')

    const result = await req.payload.find({
      collection: 'stock-requests',
      where: status ? { status: { equals: status } } : {},
      // The product as an id only: its sku/colour come from /mcp/products, so no product field leaks here
      depth: 0,
      limit: PAGE_SIZE,
      page,
      sort: ['-createdAt', '-id'],
      // Never the phone: it identifies the shopper
      select: { product: true, size: true, status: true, createdAt: true, notifiedAt: true },
    })
    return Response.json(
      {
        docs: result.docs.map((r) => ({
          id: r.id,
          productId: (typeof r.product === 'object' ? r.product?.id : r.product) ?? null,
          // Empty: any size of this product
          size: r.size || null,
          status: r.status,
          createdAt: r.createdAt,
          notifiedAt: r.notifiedAt ?? null,
        })),
        hasNextPage: result.hasNextPage,
      },
      noStore,
    )
  },
}

export const mcpEndpoints: Endpoint[] = [products, orders, stockRequests]
