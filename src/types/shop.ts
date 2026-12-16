/**
 * UI types for the store, independent of the Payload schema.
 * Product/category types come from the generated payload-types.ts.
 */
import type { PaymentMethod } from '@/lib/payment'

/** Cart line (stored in localStorage on the client). */
export interface CartItem {
  /** id of the product in Payload */
  productId: string
  /** Snapshot of title and price at the time of adding */
  title: string
  price: number
  /** Regular price while the product is on promotion */
  oldPrice?: number
  /** URL of the first image for the cart preview */
  image?: string
  slug: string
  /** Variants selected by the customer */
  size?: string
  color?: string
  quantity: number
  /** Stock of the chosen size when it was added: caps the quantity in the cart (the order API checks it again) */
  maxQuantity?: number
}

/** productId → current price (and the regular one while on promotion): api/stock and api/order → the cart */
export type CartPrices = Record<string, { price: number; oldPrice?: number }>

/** Data the customer enters at checkout. */
export interface CheckoutForm {
  customerName: string
  phone: string
  city: string
  novaPoshtaBranch: string
  email?: string
  comment?: string
  /** Empty for the quick order: the manager agrees on it by phone. */
  paymentMethod?: PaymentMethod
}
