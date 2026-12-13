import type { CollectionConfig } from 'payload'

/**
 * StockRequests: "Повідомити про наявність". A shopper leaves a phone on the product page for a sold-out
 * size (or for any size of a sold-out colour card); when the size comes back in stock (Torgsoft import or a
 * hand edit, see the Products afterChange hook and lib/stockNotify) they get one SMS and the request is closed.
 *
 * Requests come from the site through /api/stock-request; the manager may also add one by hand (a customer
 * who called). The list doubles as demand: what to restock first.
 */
export const StockRequests: CollectionConfig = {
  slug: 'stock-requests',
  admin: {
    useAsTitle: 'phone',
    defaultColumns: ['phone', 'product', 'size', 'status', 'createdAt'],
    listSearchableFields: ['phone'],
    group: 'Магазин',
    description:
      'Покупці, які чекають на товар. Коли розмір зʼявиться в наявності (імпорт із Торгсофт або правка залишку вручну), кожен отримає одне SMS, а статус зміниться на «SMS надіслано».',
  },
  labels: {
    singular: 'Запит на наявність',
    plural: 'Очікують наявності',
  },
  defaultSort: '-createdAt',
  access: {
    // Phones are personal data: admins only. The site creates requests through /api/stock-request.
    read: ({ req }) => Boolean(req.user),
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      name: 'status',
      label: 'Статус',
      type: 'select',
      required: true,
      defaultValue: 'waiting',
      options: [
        { label: 'Чекає', value: 'waiting' },
        { label: 'SMS надіслано', value: 'notified' },
        { label: 'SMS не надіслано', value: 'failed' },
        { label: 'Термін минув', value: 'expired' },
      ],
      admin: {
        position: 'sidebar',
        description:
          '«SMS не надіслано» — товар зʼявився, але SMS не пішло (див. примітку): зателефонуйте покупцю. «Термін минув» — товар зʼявився пізніше ніж через 90 днів після запиту, SMS не надсилали.',
      },
    },
    {
      name: 'product',
      label: 'Товар',
      type: 'relationship',
      relationTo: 'products',
      index: true,
      admin: { description: 'Конкретний колір товару.' },
    },
    {
      name: 'size',
      label: 'Розмір',
      type: 'text',
      admin: { description: 'Порожньо — будь-який розмір: SMS, щойно зʼявиться хоч один.' },
    },
    {
      name: 'phone',
      label: 'Телефон',
      type: 'text',
      required: true,
      index: true,
      admin: { description: 'У форматі +380XXXXXXXXX.' },
    },
    {
      name: 'locale',
      label: 'Мова сайту',
      type: 'select',
      required: true,
      defaultValue: 'uk',
      options: [
        { label: 'Українська', value: 'uk' },
        { label: 'Польська', value: 'pl' },
        { label: 'Англійська', value: 'en' },
      ],
      admin: { position: 'sidebar', description: 'Мовою сайту буде SMS і сторінка за посиланням.' },
    },
    {
      name: 'notifiedAt',
      label: 'Коли товар зʼявився',
      type: 'date',
      admin: {
        position: 'sidebar',
        readOnly: true,
        date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd.MM.yyyy HH:mm' },
      },
    },
    {
      name: 'note',
      label: 'Примітка',
      type: 'text',
      admin: { position: 'sidebar', readOnly: true },
    },
  ],
}
