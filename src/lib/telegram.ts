/**
 * Telegram: store notifications through a bot (https://core.telegram.org/bots/api#sendmessage).
 *
 * Env:
 *  - TELEGRAM_BOT_TOKEN: the bot's token from @BotFather.
 *  - TELEGRAM_CHAT_ID: where messages go: a person's chat id (the bot must have got /start from them)
 *    or a group's id (negative, the bot must be a member). Shown by
 *    https://api.telegram.org/bot<TOKEN>/getUpdates after someone writes to the bot.
 *
 * If either is unset, nothing is sent (only a warning in the log), so local development works without a bot.
 * Customer data (name, phone, address) passes through Telegram's servers: it is listed in the privacy policy.
 */
import type { CartItem } from '@/types/shop'
import { esc } from '@/lib/mail'
import { formatPrice } from '@/lib/utils'
import { reportFailure } from '@/lib/sentry'

const API_URL = 'https://api.telegram.org'

/** A slow Telegram must not hold up the shopper's "order accepted" answer. */
const TIMEOUT_MS = 5000

type Button = { text: string; url: string }

/**
 * Sends one message (Telegram HTML: <b>, <i>, <a>; everything else escaped). Never throws: a failure is only
 * logged and reported, because the order is already saved and the customer must not see an error.
 */
export async function sendTelegram(html: string, button?: Button): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID
  if (!token || !chatId) {
    console.warn('[telegram] TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID не задані — повідомлення не надіслано')
    return false
  }

  try {
    const res = await fetch(`${API_URL}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: html,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        // Telegram accepts only public https links in buttons (not localhost)
        ...(button?.url.startsWith('https://') && { reply_markup: { inline_keyboard: [[button]] } }),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const data = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null
    if (!res.ok || !data?.ok) {
      // The description says what is wrong ("chat not found", "bot was blocked by the user"…); never the token
      const failure = `Telegram ${res.status}: ${data?.description ?? 'no description'}`
      console.error('[telegram]', failure)
      reportFailure('telegram', failure)
      return false
    }
    return true
  } catch (err) {
    // The error never contains the URL with the token: fetch reports only the cause (timeout, DNS…)
    console.error('[telegram] Не вдалося надіслати:', err instanceof Error ? err.message : err)
    reportFailure('telegram', err)
    return false
  }
}

const CURRENCY = 'грн'

export const telegramText = {
  /** New order for the store: who, where, what, how much. In Ukrainian, like the store's email. */
  newOrder(order: {
    id: number | string
    customerName: string
    phone: string
    city?: string
    branch?: string
    payment: string
    comment?: string
    items: CartItem[]
    totalPrice: number
    /** Site language if not Ukrainian (the manager may answer in Polish/English) */
    locale?: string
  }): string {
    const lines = order.items.map((item) => {
      const details = [item.color, item.size].filter(Boolean).join(' · ')
      const quantity = item.quantity > 1 ? ` × ${item.quantity}` : ''
      return `• ${esc(item.title)}${details ? `, ${esc(details)}` : ''}${quantity} — ${formatPrice(item.price * item.quantity, CURRENCY)}`
    })
    const contact = [
      esc(order.customerName),
      // Plain text: Telegram itself makes the number tappable
      esc(order.phone),
      [order.city, order.branch].filter(Boolean).map(esc).join(', '),
      `Оплата: ${esc(order.payment)}`,
      order.locale && `Мова сайту: ${esc(order.locale.toUpperCase())}`,
    ].filter(Boolean)
    // Blocks separated by an empty line: heading, customer, products, comment
    return [
      `<b>Нове замовлення #${esc(order.id)}</b> — ${formatPrice(order.totalPrice, CURRENCY)}`,
      contact.join('\n'),
      lines.join('\n'),
      order.comment && `<i>${esc(order.comment)}</i>`,
    ]
      .filter(Boolean)
      .join('\n\n')
  },
}
