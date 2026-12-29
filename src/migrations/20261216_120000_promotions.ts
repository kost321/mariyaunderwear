import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Promotions collection (collections/Promotions.ts): discounts on products.
 *
 * - promotions: the table with its select enum (applies_to).
 * - promotions_rels: chosen categories, models and products, and the excluded products (hasMany).
 * - payload_locked_documents_rels.promotions_id: lock table link to the new collection.
 * - orders_products.regular_price_snapshot: the price before the discount, kept with the order line.
 *
 * Written by hand (not via migrate:create), idempotent.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE "public"."enum_promotions_applies_to" AS ENUM('selected', 'all');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    CREATE TABLE IF NOT EXISTS "promotions" (
      "id" serial PRIMARY KEY NOT NULL,
      "title" varchar NOT NULL,
      "active" boolean DEFAULT true,
      "percent" numeric NOT NULL,
      "starts_at" timestamp(3) with time zone NOT NULL,
      "ends_at" timestamp(3) with time zone,
      "applies_to" "enum_promotions_applies_to" DEFAULT 'selected' NOT NULL,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "promotions_updated_at_idx" ON "promotions" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "promotions_created_at_idx" ON "promotions" USING btree ("created_at");

    CREATE TABLE IF NOT EXISTS "promotions_rels" (
      "id" serial PRIMARY KEY NOT NULL,
      "order" integer,
      "parent_id" integer NOT NULL,
      "path" varchar NOT NULL,
      "categories_id" integer,
      "product_models_id" integer,
      "products_id" integer
    );
    DO $$ BEGIN
      ALTER TABLE "promotions_rels" ADD CONSTRAINT "promotions_rels_parent_fk"
        FOREIGN KEY ("parent_id") REFERENCES "public"."promotions"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN
      ALTER TABLE "promotions_rels" ADD CONSTRAINT "promotions_rels_categories_fk"
        FOREIGN KEY ("categories_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN
      ALTER TABLE "promotions_rels" ADD CONSTRAINT "promotions_rels_product_models_fk"
        FOREIGN KEY ("product_models_id") REFERENCES "public"."product_models"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN
      ALTER TABLE "promotions_rels" ADD CONSTRAINT "promotions_rels_products_fk"
        FOREIGN KEY ("products_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE INDEX IF NOT EXISTS "promotions_rels_order_idx" ON "promotions_rels" USING btree ("order");
    CREATE INDEX IF NOT EXISTS "promotions_rels_parent_idx" ON "promotions_rels" USING btree ("parent_id");
    CREATE INDEX IF NOT EXISTS "promotions_rels_path_idx" ON "promotions_rels" USING btree ("path");
    CREATE INDEX IF NOT EXISTS "promotions_rels_categories_id_idx" ON "promotions_rels" USING btree ("categories_id");
    CREATE INDEX IF NOT EXISTS "promotions_rels_product_models_id_idx" ON "promotions_rels" USING btree ("product_models_id");
    CREATE INDEX IF NOT EXISTS "promotions_rels_products_id_idx" ON "promotions_rels" USING btree ("products_id");

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "promotions_id" integer;
    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_promotions_fk"
        FOREIGN KEY ("promotions_id") REFERENCES "public"."promotions"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_promotions_id_idx"
      ON "payload_locked_documents_rels" USING btree ("promotions_id");

    ALTER TABLE "orders_products" ADD COLUMN IF NOT EXISTS "regular_price_snapshot" numeric;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "orders_products" DROP COLUMN IF EXISTS "regular_price_snapshot";

    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_promotions_fk";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_promotions_id_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "promotions_id";

    DROP TABLE IF EXISTS "promotions_rels";
    DROP TABLE IF EXISTS "promotions";
    DROP TYPE IF EXISTS "public"."enum_promotions_applies_to";
  `)
}
