import type { CollectionConfig, RelationshipFieldManyValidation } from 'payload'
import { dayOf, kyivDay } from '@/lib/pricing'

type PromotionData = {
  appliesTo?: string
  startsAt?: string
  categories?: unknown[]
  models?: unknown[]
  products?: unknown[]
}

const isSelected = (data: PromotionData | undefined) => data?.appliesTo === 'selected'

/** «Обране» with nothing chosen would be a promotion that silently does nothing. */
const somethingChosen: RelationshipFieldManyValidation = (_value, { data }) => {
  const d = data as PromotionData
  if (!isSelected(d) || [d.categories, d.models, d.products].some((list) => list?.length)) return true
  return 'Оберіть хоча б одну категорію, модель або товар'
}

/**
 * Promotions («Акції»): a percent off for the whole shop or for chosen categories, models and products,
 * between two days. Products keep their regular price; the discount is calculated on read (lib/pricing).
 * Promotions do not add up: a product gets the largest percent.
 */
export const Promotions: CollectionConfig = {
  slug: 'promotions',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'percent', 'appliesTo', 'startsAt', 'endsAt', 'active'],
    group: 'Магазин',
    description:
      'Знижки на товари. На сайті зʼявляються стара ціна, нова ціна, позначка «−20%» і розділ «Знижки». Ціни в картках товарів не змінюються, імпорт із Торгсофт знижок не скидає. Товари, яких немає в наявності, показуються зі звичайною ціною.',
  },
  labels: {
    singular: 'Акція',
    plural: 'Акції',
  },
  defaultSort: '-startsAt',
  access: {
    // Admins only, reading too: otherwise the public API would show promotions that have not started yet.
    read: ({ req }) => Boolean(req.user),
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      name: 'title',
      label: 'Назва акції',
      type: 'text',
      required: true,
      admin: { description: 'Напр. «Зимовий розпродаж». Покупцям не показується.' },
    },
    {
      name: 'active',
      label: 'Увімкнена',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description: 'Зніміть позначку, щоб зупинити акцію раніше.',
      },
    },
    {
      name: 'percent',
      label: 'Знижка, %',
      type: 'number',
      required: true,
      min: 1,
      max: 90,
      validate: (value: number | null | undefined) =>
        Number.isInteger(value) && value! >= 1 && value! <= 90 ? true : 'Вкажіть ціле число від 1 до 90',
      admin: {
        step: 1,
        description:
          'Ціле число від 1 до 90. Нова ціна округлюється до гривні. Якщо товар потрапляє в кілька акцій, діє найбільша знижка: вони не додаються.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'startsAt',
          label: 'Перший день',
          type: 'date',
          required: true,
          // 12:00 UTC, as the day picker stores a day
          defaultValue: () => `${kyivDay()}T12:00:00.000Z`,
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' },
            description: 'Знижка починає діяти о 00:00 за Києвом.',
          },
        },
        {
          name: 'endsAt',
          label: 'Останній день',
          type: 'date',
          validate: (value: unknown, { data }: { data: unknown }) => {
            const { startsAt } = data as PromotionData
            if (!value || !startsAt) return true
            const day = (d: unknown) => dayOf(new Date(d as string).toISOString())
            return day(value) >= day(startsAt) ? true : 'Останній день не може бути раніше першого'
          },
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' },
            description: 'Цей день ще входить в акцію. Порожньо — акція діє, поки ви її не вимкнете.',
          },
        },
      ],
    },
    {
      name: 'appliesTo',
      label: 'На що діє',
      type: 'radio',
      required: true,
      defaultValue: 'selected',
      options: [
        { label: 'Обране', value: 'selected' },
        { label: 'Весь магазин', value: 'all' },
      ],
    },
    {
      name: 'categories',
      label: 'Категорії',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
      validate: somethingChosen,
      admin: {
        condition: isSelected,
        description: 'Усі товари цих категорій, і ті, які ви додасте пізніше.',
      },
    },
    {
      name: 'models',
      label: 'Моделі',
      type: 'relationship',
      relationTo: 'product-models',
      hasMany: true,
      admin: {
        condition: isSelected,
        description: 'Усі кольори моделі.',
      },
    },
    {
      name: 'products',
      label: 'Окремі товари',
      type: 'relationship',
      relationTo: 'products',
      hasMany: true,
      admin: {
        condition: isSelected,
        description: 'Конкретні кольори. Категорії, моделі й товари можна поєднувати.',
      },
    },
    {
      name: 'excludeProducts',
      label: 'Крім товарів',
      type: 'relationship',
      relationTo: 'products',
      hasMany: true,
      admin: { description: 'Ці товари лишаються без знижки цієї акції, навіть якщо входять до обраного вище.' },
    },
  ],
}
