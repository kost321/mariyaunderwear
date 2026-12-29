import type { CollectionConfig } from 'payload'
import { PAYMENT_METHODS } from '@/lib/payment'
import { sendSms, smsText } from '@/lib/turbosms'

/**
 * Orders: customer orders.
 *
 * Fields per the spec: customerName, phone, email, products, totalPrice, status.
 *
 * Decisions:
 *  - products: an array of line items. For each line we store a relationship
 *    to the product plus a snapshot (title, price, size, color, quantity) at
 *    the time of the order. The snapshot keeps the order correct even
 *    if the price changes or the product is deleted later.
 *  - totalPrice: recalculated on the server in beforeChange; the total
 *    sent by the client is NOT trusted.
 *  - status: select with fixed values new/processing/
 *    completed/cancelled.
 *  - orderNumber: a human-readable number generated on creation.
 */
export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: {
    useAsTitle: 'orderNumber',
    defaultColumns: [
      'orderNumber',
      'customerName',
      'totalPrice',
      'paymentMethod',
      'paymentReceived',
      'ttn',
      'status',
      'createdAt',
    ],
    group: 'Магазин',
  },
  labels: {
    singular: 'Замовлення',
    plural: 'Замовлення',
  },
  access: {
    // Orders are created only by the server route /api/order (Local API,
    // overrideAccess), so public REST/GraphQL creation is closed.
    create: ({ req }) => Boolean(req.user),
    // Only a CMS administrator can view or change orders.
    read: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  hooks: {
    beforeChange: [
      ({ data, operation }) => {
        // 1. Order number: only on creation.
        if (operation === 'create' && !data.orderNumber) {
          data.orderNumber = `ORD-${Date.now()}`
        }
        // 2. Recalculate the total on the server from the line-item snapshots.
        if (Array.isArray(data.products)) {
          data.totalPrice = data.products.reduce(
            (sum: number, item: { priceSnapshot?: number; quantity?: number }) =>
              sum + (item.priceSnapshot ?? 0) * (item.quantity ?? 1),
            0,
          )
        }
        return data
      },
    ],
    afterChange: [
      // SMS with the TTN once the manager enters it (or corrects it) in the admin.
      // sendSms never throws, so a TurboSMS failure does not block saving the order.
      async ({ doc, previousDoc, operation }) => {
        const ttn = typeof doc.ttn === 'string' ? doc.ttn.trim() : ''
        const prevTtn = typeof previousDoc?.ttn === 'string' ? previousDoc.ttn.trim() : ''
        if (operation === 'update' && ttn && ttn !== prevTtn && doc.status !== 'cancelled') {
          await sendSms(doc.phone, smsText.orderShipped(doc.id, ttn))
        }
        return doc
      },
    ],
  },
  fields: [
    {
      name: 'orderNumber',
      label: 'Номер замовлення',
      type: 'text',
      admin: {
        readOnly: true,
        position: 'sidebar',
      },
    },
    {
      name: 'status',
      label: 'Статус',
      type: 'select',
      required: true,
      defaultValue: 'new',
      options: [
        { label: 'Новий', value: 'new' },
        { label: 'В обробці', value: 'processing' },
        { label: 'Виконано', value: 'completed' },
        { label: 'Скасовано', value: 'cancelled' },
      ],
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'paymentMethod',
      label: 'Спосіб оплати',
      type: 'select',
      options: PAYMENT_METHODS.map(({ value, label }) => ({ value, label })),
      admin: {
        position: 'sidebar',
        description: 'Обирає покупець на сайті; менеджер уточнює під час дзвінка.',
      },
    },
    {
      name: 'paymentReceived',
      label: 'Оплата отримана',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description: 'Передоплата надійшла на рахунок або післяплату отримано від Нової пошти.',
      },
    },
    {
      name: 'ttn',
      label: 'ТТН Нової пошти',
      type: 'text',
      maxLength: 30,
      admin: {
        position: 'sidebar',
        description: 'Після збереження покупцю піде SMS з цим номером.',
      },
    },
    {
      name: 'customerName',
      label: "Ім'я покупця",
      type: 'text',
      required: true,
    },
    {
      name: 'phone',
      label: 'Телефон',
      type: 'text',
      required: true,
    },
    {
      name: 'email',
      label: 'Email',
      type: 'email',
    },
    {
      name: 'comment',
      label: 'Коментар до замовлення',
      type: 'textarea',
    },
    {
      name: 'products',
      label: 'Склад замовлення',
      type: 'array',
      minRows: 1,
      labels: { singular: 'Позиція', plural: 'Позиції' },
      fields: [
        {
          name: 'product',
          label: 'Товар',

          type: 'relationship',
          relationTo: 'products',
          required: true,
        },
        {
          name: 'titleSnapshot',
          label: 'Назва (знімок)',
          type: 'text',
        },
        {
          name: 'priceSnapshot',
          label: 'Ціна на момент замовлення, ₴',
          type: 'number',
          required: true,
        },
        {
          name: 'regularPriceSnapshot',
          label: 'Ціна без знижки, ₴',
          type: 'number',
          admin: {
            readOnly: true,
            // Only on lines bought on promotion
            condition: (_, line) => typeof line?.regularPriceSnapshot === 'number',
            description: 'Товар куплено за акцією: це звичайна ціна на момент замовлення.',
          },
        },
        {
          name: 'size',
          label: 'Розмір',
          type: 'text',
        },
        {
          name: 'color',
          label: 'Колір',
          type: 'text',
        },
        {
          name: 'quantity',
          label: 'Кількість',
          type: 'number',
          required: true,
          min: 1,
          defaultValue: 1,
        },
      ],
    },
    {
      name: 'totalPrice',
      label: 'Разом, ₴',
      type: 'number',
      admin: {
        readOnly: true,
        description: 'Розраховується автоматично на сервері.',
      },
    },
  ],
}
