import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * products.show_when_inactive (collections/Products.ts «Показувати сторінку за посиланням»): an inactive product
 * still opens by its link as «Знято з продажу». Existing rows get true, the same as a new product.
 *
 * Written by hand (not via migrate:create), idempotent.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "show_when_inactive" boolean DEFAULT true;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "products" DROP COLUMN IF EXISTS "show_when_inactive";
  `)
}
