import * as migration_20260618_141301 from './20260618_141301';
import * as migration_20260908_075419_color_models from './20260908_075419_color_models';
import * as migration_20260909_100000_settings_global from './20260909_100000_settings_global';
import * as migration_20260909_140000_description_to_html from './20260909_140000_description_to_html';
import * as migration_20260917_210000_related_products from './20260917_210000_related_products';
import * as migration_20260920_160352_care_html from './20260920_160352_care_html';
import * as migration_20260924_180000_sizes_stock_wholesale_price from './20260924_180000_sizes_stock_wholesale_price';
import * as migration_20260928_120000_products_images_cascade from './20260928_120000_products_images_cascade';
import * as migration_20261011_120000_payload_3_90_columns from './20261011_120000_payload_3_90_columns';
import * as migration_20261028_120000_order_payment_ttn from './20261028_120000_order_payment_ttn';
import * as migration_20261101_120000_materials from './20261101_120000_materials';
import * as migration_20261101_150000_materials_care_text from './20261101_150000_materials_care_text';
import * as migration_20261112_120000_products_bestseller from './20261112_120000_products_bestseller';
import * as migration_20261121_120000_reviews from './20261121_120000_reviews';
import * as migration_20261128_120000_localization from './20261128_120000_localization';
import * as migration_20261201_120000_stock_requests from './20261201_120000_stock_requests';
import * as migration_20261216_120000_promotions from './20261216_120000_promotions';
import * as migration_20261220_120000_products_show_when_inactive from './20261220_120000_products_show_when_inactive';

export const migrations = [
  {
    up: migration_20260618_141301.up,
    down: migration_20260618_141301.down,
    name: '20260618_141301',
  },
  {
    up: migration_20260908_075419_color_models.up,
    down: migration_20260908_075419_color_models.down,
    name: '20260908_075419_color_models',
  },
  {
    up: migration_20260909_100000_settings_global.up,
    down: migration_20260909_100000_settings_global.down,
    name: '20260909_100000_settings_global',
  },
  {
    up: migration_20260909_140000_description_to_html.up,
    down: migration_20260909_140000_description_to_html.down,
    name: '20260909_140000_description_to_html',
  },
  {
    up: migration_20260917_210000_related_products.up,
    down: migration_20260917_210000_related_products.down,
    name: '20260917_210000_related_products',
  },
  {
    up: migration_20260920_160352_care_html.up,
    down: migration_20260920_160352_care_html.down,
    name: '20260920_160352_care_html',
  },
  {
    up: migration_20260924_180000_sizes_stock_wholesale_price.up,
    down: migration_20260924_180000_sizes_stock_wholesale_price.down,
    name: '20260924_180000_sizes_stock_wholesale_price',
  },
  {
    up: migration_20260928_120000_products_images_cascade.up,
    down: migration_20260928_120000_products_images_cascade.down,
    name: '20260928_120000_products_images_cascade',
  },
  {
    up: migration_20261011_120000_payload_3_90_columns.up,
    down: migration_20261011_120000_payload_3_90_columns.down,
    name: '20261011_120000_payload_3_90_columns',
  },
  {
    up: migration_20261028_120000_order_payment_ttn.up,
    down: migration_20261028_120000_order_payment_ttn.down,
    name: '20261028_120000_order_payment_ttn',
  },
  {
    up: migration_20261101_120000_materials.up,
    down: migration_20261101_120000_materials.down,
    name: '20261101_120000_materials',
  },
  {
    up: migration_20261101_150000_materials_care_text.up,
    down: migration_20261101_150000_materials_care_text.down,
    name: '20261101_150000_materials_care_text',
  },
  {
    up: migration_20261112_120000_products_bestseller.up,
    down: migration_20261112_120000_products_bestseller.down,
    name: '20261112_120000_products_bestseller',
  },
  {
    up: migration_20261121_120000_reviews.up,
    down: migration_20261121_120000_reviews.down,
    name: '20261121_120000_reviews',
  },
  {
    up: migration_20261128_120000_localization.up,
    down: migration_20261128_120000_localization.down,
    name: '20261128_120000_localization',
  },
  {
    up: migration_20261201_120000_stock_requests.up,
    down: migration_20261201_120000_stock_requests.down,
    name: '20261201_120000_stock_requests',
  },
  {
    up: migration_20261216_120000_promotions.up,
    down: migration_20261216_120000_promotions.down,
    name: '20261216_120000_promotions',
  },
  {
    up: migration_20261220_120000_products_show_when_inactive.up,
    down: migration_20261220_120000_products_show_when_inactive.down,
    name: '20261220_120000_products_show_when_inactive',
  },
];
