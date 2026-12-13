import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * StockRequests collection (collections/StockRequests.ts): "Повідомити про наявність".
 *
 * - stock_requests: the table with its two select enums (status, locale), link to products.
 * - payload_locked_documents_rels.stock_requests_id: lock table link to the new collection.
 *
 * Written by hand (not via migrate:create) after `payload generate:db-schema`, idempotent.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE "public"."enum_stock_requests_status" AS ENUM('waiting', 'notified', 'failed', 'expired');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN
      CREATE TYPE "public"."enum_stock_requests_locale" AS ENUM('uk', 'pl', 'en');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    CREATE TABLE IF NOT EXISTS "stock_requests" (
      "id" serial PRIMARY KEY NOT NULL,
      "status" "enum_stock_requests_status" DEFAULT 'waiting' NOT NULL,
      "product_id" integer,
      "size" varchar,
      "phone" varchar NOT NULL,
      "locale" "enum_stock_requests_locale" DEFAULT 'uk' NOT NULL,
      "notified_at" timestamp(3) with time zone,
      "note" varchar,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    DO $$ BEGIN
      ALTER TABLE "stock_requests" ADD CONSTRAINT "stock_requests_product_id_products_id_fk"
        FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE INDEX IF NOT EXISTS "stock_requests_product_idx" ON "stock_requests" USING btree ("product_id");
    CREATE INDEX IF NOT EXISTS "stock_requests_phone_idx" ON "stock_requests" USING btree ("phone");
    CREATE INDEX IF NOT EXISTS "stock_requests_updated_at_idx" ON "stock_requests" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "stock_requests_created_at_idx" ON "stock_requests" USING btree ("created_at");

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "stock_requests_id" integer;
    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_stock_requests_fk"
        FOREIGN KEY ("stock_requests_id") REFERENCES "public"."stock_requests"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_stock_requests_id_idx"
      ON "payload_locked_documents_rels" USING btree ("stock_requests_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_stock_requests_fk";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_stock_requests_id_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "stock_requests_id";

    DROP TABLE IF EXISTS "stock_requests";
    DROP TYPE IF EXISTS "public"."enum_stock_requests_locale";
    DROP TYPE IF EXISTS "public"."enum_stock_requests_status";
  `)
}
