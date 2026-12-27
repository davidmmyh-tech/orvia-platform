import { createCipheriv, randomBytes } from "node:crypto";
import { resetE2eStores, runSql } from "@orvistra/testing/e2e";
import { CATALOG, CUSTOM_PAGE, STORE_1_GATEWAY_KEY, STORE_1_PREVIEW_TOKEN, STORE_SECRETS_KEY } from "./env";
import { API_DIR, BAZAAR_STORE, DOMAIN_STORE, DRAFT_STORE, E2E_DATABASE_URL, E2E_REDIS_URL, OLD_SLUG,
  MESSAGES_STORE, SHOWCASE_STORE, STORE_1, STORE_2, SUSPENDED_STORE, TOGGLED_STORE, UNAVAILABLE_STORE } from "./env";

/**
 * Every run starts from an empty install with stores open to the public (`storefront` on) and two
 * published stores, each in an account and workspace of its own that pays for a plan and has its
 * website; a draft store with a preview link; a published store whose workspace has no website
 * (unavailable); one more public store for the test that takes it down; and an address the first
 * store gave up. The first store has its own (simulated) gateway, so its checkout offers paying online, and a brief, brand colours and saved settings of its own; the
 * others are drawn from their template's defaults: the e2e database is migrated and emptied, its Redis db flushed (the remembered hosts too).
 * Needs local services up (`pnpm services:up`); playwright.config.ts builds the API and this app.
 */
/** The first store's gateway keys sealed as the API seals them (`sealSecret`, common/security/secret-box.ts): its checkout offers paying online. */
function sealedGatewayKeys(): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(STORE_SECRETS_KEY, "base64"), iv);
  const text = Buffer.concat([cipher.update(JSON.stringify({ secretKey: STORE_1_GATEWAY_KEY }), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), text.toString("base64url")].join(".");
}

const TWO_STORES = `BEGIN;
INSERT INTO accounts (id, activated_at, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000a1', now(), now()),
  ('00000000-0000-4000-8000-0000000000a2', now(), now());
INSERT INTO workspaces (id, account_id, name, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 'Test Business 1', now()),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a2', 'Test Business 2', now()),
  ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000a2', 'Test Business 3', now()),
  ('00000000-0000-4000-8000-0000000000b4', '00000000-0000-4000-8000-0000000000a2', 'Test Business 4', now()),
  ('00000000-0000-4000-8000-0000000000b5', '00000000-0000-4000-8000-0000000000a2', 'Test Business 5', now()),
  ('00000000-0000-4000-8000-0000000000b6', '00000000-0000-4000-8000-0000000000a2', 'Test Business 6', now());
-- A plan each account pays for, and a website staff gave: what makes a published store public.
INSERT INTO packages (id, key, status, sort_order, current_version, created_at, published_at, card)
  VALUES ('00000000-0000-4000-8000-0000000000e1', 'e2e-starter', 'active', 1, 1, now(), now(), '{}');
INSERT INTO package_versions (id, package_id, version, name, description, limits, created_at)
  VALUES ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000e1', 1,
  '{"en":"Test Starter","ar":"باقة الاختبار"}', '{"en":"A test package.","ar":"باقة اختبار."}',
  '{"users":{"unlimited":false,"max":3},"workspaces":{"unlimited":false,"max":5},"aiCredits":{"unlimited":false,"max":500},"storageMb":{"unlimited":false,"max":1024}}', now());
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at) VALUES
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1', 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', '00000000-0000-4000-8000-0000000000f1', now(), now()),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000a2', 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', '00000000-0000-4000-8000-0000000000f2', now(), now());
UPDATE workspaces SET website_given_at = now() WHERE id <> '00000000-0000-4000-8000-0000000000b4';
INSERT INTO feature_flags (key, enabled, updated_at) VALUES ('storefront', true, now()), ('store_payments', true, now()), ('site_pages', true, now());
INSERT INTO stores (id, workspace_id, slug, languages, default_language, set_up_at, published_at, created_at, updated_at) VALUES
  ('${STORE_1.id}', '00000000-0000-4000-8000-0000000000b1', '${STORE_1.slug}', ARRAY['en','ar'], 'en', now(), now(), now(), now()),
  ('${STORE_2.id}', '00000000-0000-4000-8000-0000000000b2', '${STORE_2.slug}', ARRAY['ar'], 'ar', now(), now(), now(), now()),
  ('${UNAVAILABLE_STORE.id}', '00000000-0000-4000-8000-0000000000b4', '${UNAVAILABLE_STORE.slug}', ARRAY['en'], 'en', now(), now(), now(), now()),
  ('${TOGGLED_STORE.id}', '00000000-0000-4000-8000-0000000000b5', '${TOGGLED_STORE.slug}', ARRAY['en'], 'en', now(), now(), now(), now());
INSERT INTO stores (id, workspace_id, slug, languages, default_language, set_up_at, published_at, suspended_at, preview_token, created_at, updated_at) VALUES
  ('${SUSPENDED_STORE.id}', '00000000-0000-4000-8000-0000000000b6', '${SUSPENDED_STORE.slug}', ARRAY['en'], 'en', now(), now(), now(), '${SUSPENDED_STORE.previewToken}', now(), now());
INSERT INTO store_gateways (id, store_id, gateway, keys, shown, simulated, state, connected_at, checked_at) VALUES
  ('00000000-0000-4000-8000-0000000000d9', '${STORE_1.id}', 'simulated', '${sealedGatewayKeys()}', '{}', true, 'working', now(), now());
INSERT INTO store_slug_holds (id, slug, account_id, store_id, released_at, held_until) VALUES
  ('00000000-0000-4000-8000-0000000000d1', '${OLD_SLUG}', '00000000-0000-4000-8000-0000000000a1', '${STORE_1.id}', now(), now() + interval '90 days');
INSERT INTO stores (id, workspace_id, slug, languages, default_language, set_up_at, preview_token, created_at, updated_at) VALUES
  ('${DRAFT_STORE.id}', '00000000-0000-4000-8000-0000000000b3', '${DRAFT_STORE.slug}', ARRAY['en'], 'en', now(), '${DRAFT_STORE.previewToken}', now(), now());
UPDATE stores SET preview_token = '${STORE_1_PREVIEW_TOKEN}' WHERE id = '${STORE_1.id}';
-- What the first store's site has whatever its template: a line, a link, and one policy of the four written.
UPDATE stores SET site_content = '{"announcement":{"show":true,"text":{"en":"Free delivery on test orders","ar":"توصيل مجاني لطلبات الاختبار"}},"social":[{"network":"instagram","url":"https://www.instagram.com/test-brand-1"}],"policies":{"shipping":{"en":"Sent within two test days.","ar":""}}}' WHERE id = '${STORE_1.id}';
-- The first store's own facts and settings (docs/features/sites/templates.md).
INSERT INTO workspace_briefs (workspace_id, business, channels, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-0000000000b1',
   '{"name":"Test Brand 1","offer":"Handmade test bags for people who test.","category":"handmade","sellsVia":["social_pages"],"customersIn":"Cairo"}',
   '{"items":[{"channel":"instagram","handle":"https://www.instagram.com/test-brand-1"},{"channel":"whatsapp","handle":"+20 100 000 0000"}]}', now(), now());
-- How the first two businesses are reached (docs/features/business-details.md): the first shows its address, the second keeps it private.
INSERT INTO business_details (workspace_id, phone, whatsapp, email, governorate, area, street, landmark, maps_link, hours, show_address, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-0000000000b1', '+201001234567', '+201112223334', 'hello@test-brand-1.example', 'CAI', '3', '12 Test Street', 'Beside the test pharmacy', 'https://maps.app.goo.gl/test1',
   '{"days":{"0":[{"from":"10:00","to":"18:00"}],"1":[{"from":"10:00","to":"18:00"}],"2":[{"from":"10:00","to":"18:00"}],"3":[{"from":"10:00","to":"18:00"}],"4":[{"from":"10:00","to":"18:00"}],"5":[],"6":[]}}', true, now(), now()),
  ('00000000-0000-4000-8000-0000000000b2', '+201001234568', NULL, NULL, 'GIZ', '103', '34 Private Test Street', NULL, 'https://maps.app.goo.gl/test2', NULL, false, now(), now());
INSERT INTO brand_colors (id, workspace_id, hex, role, created_at) VALUES
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-0000000000b1', '#0A7F5B', 'main', now()),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-0000000000b1', '#C9A227', 'accent', now());
INSERT INTO store_template_settings (id, store_id, template_key, version, settings, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000201', '${STORE_1.id}', 'essential', 1,
   '{"theme":{"headingFont":"Cairo"},"home":{"hero":{"title":{"en":"Bags that last","ar":"حقائب تدوم"}}},"notFound":{"title":{"en":"Nothing on this shelf"}},"footer":{"note":{"en":"Made in a test."}}}', now());
-- The first store's catalog (docs/features/commerce/storefront-catalog.md).
INSERT INTO categories (id, store_id, slug, name, position, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000301', '${STORE_1.id}', '${CATALOG.category}', '{"en":"Bags","ar":"حقائب"}', 0, now(), now());
INSERT INTO products (id, store_id, slug, title, description, featured, published_at, created_at, updated_at) VALUES
  ('${CATALOG.tote.id}', '${STORE_1.id}', 'test-tote', '{"en":"Test tote","ar":"حقيبة قماشية"}', '{"en":"A canvas tote for tests.","ar":"حقيبة قماشية للاختبار."}', true, now() - interval '3 hours', now(), now()),
  ('0a1b2c3e-0000-4000-8000-000000000001', '${STORE_1.id}', 'test-backpack', '{"en":"Test backpack","ar":"حقيبة ظهر"}', '{"en":"A backpack for tests.","ar":""}', false, now() - interval '2 hours', now(), now()),
  ('0a1b2c3f-0000-4000-8000-000000000001', '${STORE_1.id}', 'test-pouch', '{"en":"Test pouch","ar":"محفظة اختبار"}', '{"en":"","ar":""}', false, now() - interval '1 hour', now(), now()),
  ('0a1b2c40-0000-4000-8000-000000000001', '${STORE_1.id}', 'test-hidden', '{"en":"Test hidden","ar":""}', '{"en":"","ar":""}', false, NULL, now(), now());
INSERT INTO product_categories (product_id, category_id) VALUES
  ('${CATALOG.tote.id}', '00000000-0000-4000-8000-000000000301'),
  ('0a1b2c3e-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000301');
INSERT INTO product_options (id, product_id, position, name) VALUES ('00000000-0000-4000-8000-000000000311', '${CATALOG.tote.id}', 0, '{"en":"Size","ar":"المقاس"}');
INSERT INTO product_option_values (id, option_id, position, label) VALUES
  ('00000000-0000-4000-8000-000000000321', '00000000-0000-4000-8000-000000000311', 0, '{"en":"Small","ar":"صغير"}'),
  ('00000000-0000-4000-8000-000000000322', '00000000-0000-4000-8000-000000000311', 1, '{"en":"Large","ar":"كبير"}');
INSERT INTO product_variants (id, product_id, store_id, combination, price, sale_price, cost, stock, position, created_at, updated_at) VALUES
  ('${CATALOG.tote.small}', '${CATALOG.tote.id}', '${STORE_1.id}', '00000000-0000-4000-8000-000000000321', 45000, NULL, 20000, 5, 0, now(), now()),
  ('${CATALOG.tote.large}', '${CATALOG.tote.id}', '${STORE_1.id}', '00000000-0000-4000-8000-000000000322', 50000, 40000, 20000, 0, 1, now(), now()),
  ('0a1b2c3e-0000-4000-8000-0000000000a1', '0a1b2c3e-0000-4000-8000-000000000001', '${STORE_1.id}', '', 120000, NULL, NULL, 2, 0, now(), now()),
  ('${CATALOG.pouch.variant}', '0a1b2c3f-0000-4000-8000-000000000001', '${STORE_1.id}', '', 10000, NULL, NULL, 9, 0, now(), now()),
  ('0a1b2c40-0000-4000-8000-0000000000a1', '0a1b2c40-0000-4000-8000-000000000001', '${STORE_1.id}', '', 10000, NULL, NULL, 9, 0, now(), now());
INSERT INTO product_variant_values (variant_id, option_id, value_id) VALUES
  ('${CATALOG.tote.small}', '00000000-0000-4000-8000-000000000311', '00000000-0000-4000-8000-000000000321'),
  ('${CATALOG.tote.large}', '00000000-0000-4000-8000-000000000311', '00000000-0000-4000-8000-000000000322');
-- Its ways to ship and its number for orders through chat (docs/features/commerce/checkout.md).
INSERT INTO shipping_ways (id, store_id, kind, position, name, price, free_over, zones, delivery_time, pickup_address, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000341', '${STORE_1.id}', 'delivery', 0, '{"en":"Courier","ar":"مندوب"}', 5000, NULL, ARRAY[]::text[], '{"en":"2 to 4 days","ar":"من يومين إلى ٤ أيام"}', NULL, now(), now()),
  ('00000000-0000-4000-8000-000000000342', '${STORE_1.id}', 'pickup', 1, '{"en":"Pick up","ar":"استلام"}', 0, NULL, ARRAY[]::text[], '{"en":"","ar":""}', '{"en":"Test shop, 1 Test Street","ar":"متجر الاختبار"}', now(), now());
UPDATE stores SET order_chat_phone = '+201000000001' WHERE id = '${STORE_1.id}';
INSERT INTO product_sections (id, product_id, position, title, content) VALUES
  ('00000000-0000-4000-8000-000000000331', '${CATALOG.tote.id}', 0, '{"en":"Care","ar":"العناية"}',
   '{"en":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Wash cold. See our "},{"type":"text","text":"returns","marks":[{"type":"link","attrs":{"href":"/policies/returns"}}]}]}]},"ar":null}');
-- Its custom pages, as the API's cleaner stores them (docs/features/sites/custom-pages.md).
INSERT INTO store_pages (id, store_id, kind, title, description, slug, in_menu, draft, revision, live, live_revision, published_at, first_published_at, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000401', '${STORE_1.id}', 'extra', '{"en":"Winter sale","ar":"تخفيضات الشتاء"}', '{"en":"","ar":""}', '${CUSTOM_PAGE.slug}', true, '{}', 1,
   '{"en":{"css":".custom-page .cp-cover{position:absolute;inset:-2000px 0;z-index:9999;background:var(--s-main);opacity:.01}","tree":[{"tag":"div","attrs":{"class":"cp-cover"},"children":[]},{"tag":"section","children":[{"tag":"h1","children":["Winter at the test shop"]},{"tag":"p","attrs":{"class":"cp-lead"},"children":["Warm things."]}]},{"tag":"section","attrs":{"class":"cp-soft"},"children":[{"block":"product","product":"${CATALOG.tote.id}"},{"block":"products","category":"00000000-0000-4000-8000-000000000301","count":4}]}]},"ar":{"css":"","tree":[{"tag":"section","children":[{"tag":"h1","children":["شتاء متجر الاختبار"]}]}]}}', 1, now(), now(), now(), now()),
  ('00000000-0000-4000-8000-000000000402', '${STORE_1.id}', 'extra', '{"en":"Not yet","ar":""}', '{"en":"","ar":""}', '${CUSTOM_PAGE.draftSlug}', false, '{"en":{"css":"","tree":[{"tag":"h1","children":["Not shown yet"]}]}}', 1, NULL, NULL, NULL, NULL, now(), now());
UPDATE store_pages SET draft = live WHERE live IS NOT NULL;
-- A store at its merchant's own domain (docs/features/sites/own-domains.md), in an account whose paid period includes one.
INSERT INTO accounts (id, activated_at, created_at) VALUES ('00000000-0000-4000-8000-0000000000a3', now(), now());
INSERT INTO workspaces (id, account_id, name, created_at, website_given_at) VALUES ('00000000-0000-4000-8000-0000000000b7', '00000000-0000-4000-8000-0000000000a3', 'Test Business 7', now(), now());
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at) VALUES
  ('00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000a3', 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', '00000000-0000-4000-8000-0000000000f3', now(), now());
INSERT INTO payments (id, account_id, kind, purpose, package_version_id, billing_period, provider, amount, currency, status, simulated, created_at)
  VALUES ('00000000-0000-4000-8000-0000000000f4', '00000000-0000-4000-8000-0000000000a3', 'charge', 'subscription_start', '00000000-0000-4000-8000-0000000000e2', 'month_1', 'simulated', 10000, 'EGP', 'succeeded', true, now());
INSERT INTO subscription_periods (id, subscription_id, number, starts_at, ends_at, package_version_id, period, currency, amount, name, limits, rollover_enabled, includes_own_domain, payment_id)
  SELECT gen_random_uuid(), '00000000-0000-4000-8000-0000000000f3', 1, now(), now() + interval '30 days', id, 'month_1', 'EGP', 10000, name, limits, false, true, '00000000-0000-4000-8000-0000000000f4' FROM package_versions WHERE id = '00000000-0000-4000-8000-0000000000e2';
INSERT INTO stores (id, workspace_id, slug, languages, default_language, set_up_at, published_at, created_at, updated_at) VALUES
  ('${DOMAIN_STORE.id}', '00000000-0000-4000-8000-0000000000b7', '${DOMAIN_STORE.slug}', ARRAY['en','ar'], 'en', now(), now(), now(), now());
INSERT INTO store_domains (id, store_id, hostname, proof_token, status, proved_at, waiting_since, live_at, checked_at, next_check_at, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000d7', '${DOMAIN_STORE.id}', '${DOMAIN_STORE.hostname}', 'e2e-not-real', 'live', now(), now(), now(), now(), now() + interval '1 day', now());
-- A store in the one-product template, Showcase (docs/features/sites/templates.md), in its own account: three products in two categories, one way to ship, and a custom page.
INSERT INTO accounts (id, activated_at, created_at) VALUES ('00000000-0000-4000-8000-0000000000a4', now(), now());
INSERT INTO workspaces (id, account_id, name, created_at, website_given_at) VALUES ('00000000-0000-4000-8000-0000000000b8', '00000000-0000-4000-8000-0000000000a4', 'Test Business 8', now(), now());
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at) VALUES
  ('00000000-0000-4000-8000-0000000000f8', '00000000-0000-4000-8000-0000000000a4', 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', '00000000-0000-4000-8000-0000000000f8', now(), now());
INSERT INTO stores (id, workspace_id, slug, languages, default_language, template_key, set_up_at, published_at, created_at, updated_at) VALUES
  ('${SHOWCASE_STORE.id}', '00000000-0000-4000-8000-0000000000b8', '${SHOWCASE_STORE.slug}', ARRAY['en','ar'], 'en', 'showcase', now(), now(), now(), now());
-- Shoppers' messages and the live chat (docs/features/sites/messages.md): on for every store, and one store with its chat on all day.
INSERT INTO feature_flags (key, enabled, updated_at) VALUES ('store_messages', true, now());
INSERT INTO accounts (id, activated_at, created_at) VALUES ('00000000-0000-4000-8000-0000000000a5', now(), now());
INSERT INTO workspaces (id, account_id, name, created_at, website_given_at) VALUES ('00000000-0000-4000-8000-0000000000b9', '00000000-0000-4000-8000-0000000000a5', 'Test Business 9', now(), now());
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at) VALUES
  ('00000000-0000-4000-8000-0000000000f9', '00000000-0000-4000-8000-0000000000a5', 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', '00000000-0000-4000-8000-0000000000f9', now(), now());
INSERT INTO stores (id, workspace_id, slug, languages, default_language, set_up_at, published_at, created_at, updated_at) VALUES
  ('${MESSAGES_STORE.id}', '00000000-0000-4000-8000-0000000000b9', '${MESSAGES_STORE.slug}', ARRAY['en','ar'], 'en', now(), now(), now(), now());
INSERT INTO store_chat_settings (store_id, enabled, hours, updated_at) VALUES
  ('${MESSAGES_STORE.id}', true, '{"days":{"0":[{"from":"00:00","to":"23:59"}],"1":[{"from":"00:00","to":"23:59"}],"2":[{"from":"00:00","to":"23:59"}],"3":[{"from":"00:00","to":"23:59"}],"4":[{"from":"00:00","to":"23:59"}],"5":[{"from":"00:00","to":"23:59"}],"6":[{"from":"00:00","to":"23:59"}]}}', now());
INSERT INTO store_template_settings (id, store_id, template_key, version, settings, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000208', '${SHOWCASE_STORE.id}', 'showcase', 1, '{"home":{"hero":{"title":{"en":"Bowls for every day","ar":"أطباق لكل يوم"}}}}', now()),
  ('00000000-0000-4000-8000-000000000209', '${SHOWCASE_STORE.id}', 'essential', 1, '{"home":{"hero":{"title":{"en":"Left behind in the first template"}}}}', now());
INSERT INTO categories (id, store_id, slug, name, position, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000381', '${SHOWCASE_STORE.id}', 'table', '{"en":"Table","ar":"السفرة"}', 0, now(), now()),
  ('00000000-0000-4000-8000-000000000382', '${SHOWCASE_STORE.id}', 'kitchen', '{"en":"Kitchen","ar":"المطبخ"}', 1, now(), now());
INSERT INTO products (id, store_id, slug, title, description, featured, published_at, created_at, updated_at) VALUES
  ('0a1b2d01-0000-4000-8000-000000000001', '${SHOWCASE_STORE.id}', 'test-bowl', '{"en":"Test bowl","ar":"طبق اختبار"}', '{"en":"A bowl for tests.","ar":"طبق للاختبار."}', true, now() - interval '3 hours', now(), now()),
  ('0a1b2d02-0000-4000-8000-000000000001', '${SHOWCASE_STORE.id}', 'test-cup', '{"en":"Test cup","ar":"كوباية اختبار"}', '{"en":"","ar":""}', false, now() - interval '2 hours', now(), now()),
  ('0a1b2d03-0000-4000-8000-000000000001', '${SHOWCASE_STORE.id}', 'test-jar', '{"en":"Test jar","ar":"برطمان اختبار"}', '{"en":"","ar":""}', false, now() - interval '1 hour', now(), now());
INSERT INTO product_categories (product_id, category_id) VALUES
  ('0a1b2d01-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000381'),
  ('0a1b2d02-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000381'),
  ('0a1b2d03-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000382');
INSERT INTO product_options (id, product_id, position, name) VALUES ('00000000-0000-4000-8000-000000000385', '0a1b2d01-0000-4000-8000-000000000001', 0, '{"en":"Glaze","ar":"اللون"}');
INSERT INTO product_option_values (id, option_id, position, label) VALUES
  ('00000000-0000-4000-8000-000000000386', '00000000-0000-4000-8000-000000000385', 0, '{"en":"White","ar":"أبيض"}'),
  ('00000000-0000-4000-8000-000000000387', '00000000-0000-4000-8000-000000000385', 1, '{"en":"Blue","ar":"أزرق"}');
INSERT INTO product_variants (id, product_id, store_id, combination, price, sale_price, cost, stock, position, created_at, updated_at) VALUES
  ('0a1b2d01-0000-4000-8000-0000000000a1', '0a1b2d01-0000-4000-8000-000000000001', '${SHOWCASE_STORE.id}', '00000000-0000-4000-8000-000000000386', 30000, 25000, NULL, 8, 0, now(), now()),
  ('0a1b2d01-0000-4000-8000-0000000000a2', '0a1b2d01-0000-4000-8000-000000000001', '${SHOWCASE_STORE.id}', '00000000-0000-4000-8000-000000000387', 32000, NULL, NULL, 8, 1, now(), now()),
  ('0a1b2d02-0000-4000-8000-0000000000a1', '0a1b2d02-0000-4000-8000-000000000001', '${SHOWCASE_STORE.id}', '', 12000, NULL, NULL, 0, 0, now(), now()),
  ('0a1b2d03-0000-4000-8000-0000000000a1', '0a1b2d03-0000-4000-8000-000000000001', '${SHOWCASE_STORE.id}', '', 9000, NULL, NULL, 4, 0, now(), now());
INSERT INTO product_variant_values (variant_id, option_id, value_id) VALUES
  ('0a1b2d01-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000385', '00000000-0000-4000-8000-000000000386'),
  ('0a1b2d01-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000385', '00000000-0000-4000-8000-000000000387');
INSERT INTO shipping_ways (id, store_id, kind, position, name, price, free_over, zones, delivery_time, pickup_address, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000388', '${SHOWCASE_STORE.id}', 'pickup', 0, '{"en":"Pick up","ar":"استلام"}', 0, NULL, ARRAY[]::text[], '{"en":"","ar":""}', '{"en":"Test shop, 8 Test Street","ar":"متجر الاختبار"}', now(), now());
INSERT INTO store_pages (id, store_id, kind, title, description, slug, in_menu, draft, revision, live, live_revision, published_at, first_published_at, created_at, updated_at)
  SELECT '00000000-0000-4000-8000-000000000408', '${SHOWCASE_STORE.id}', 'extra', '{"en":"Test gifts","ar":"هدايا اختبار"}', '{"en":"","ar":""}', 'test-gifts', true, page, 1, page, 1, now(), now(), now(), now()
  FROM (VALUES ('{"en":{"css":"","tree":[{"tag":"section","attrs":{"class":"cp-center"},"children":[{"tag":"h1","children":["Gifts from the shelf"]},{"tag":"p","attrs":{"class":"cp-lead"},"children":["Small things."]}]},{"tag":"section","children":[{"block":"products","category":"00000000-0000-4000-8000-000000000381","count":4}]},{"tag":"section","attrs":{"class":"cp-strong cp-center"},"children":[{"tag":"h2","children":["Ready?"]}]}]}}'::jsonb)) AS written(page);
-- A store in the Bazaar template: what is added to the cart without leaving the page (docs/features/commerce/storefront-catalog.md).
INSERT INTO accounts (id, activated_at, created_at) VALUES ('00000000-0000-4000-8000-0000000000a6', now(), now());
INSERT INTO workspaces (id, account_id, name, created_at, website_given_at) VALUES ('00000000-0000-4000-8000-0000000000ba', '00000000-0000-4000-8000-0000000000a6', 'Test Business 10', now(), now());
INSERT INTO subscriptions (id, account_id, status, package_id, period, start_key, created_at, activated_at) VALUES
  ('00000000-0000-4000-8000-0000000000fa', '00000000-0000-4000-8000-0000000000a6', 'active', '00000000-0000-4000-8000-0000000000e1', 'month_1', '00000000-0000-4000-8000-0000000000fa', now(), now());
INSERT INTO stores (id, workspace_id, slug, languages, default_language, template_key, set_up_at, published_at, created_at, updated_at) VALUES
  ('${BAZAAR_STORE.id}', '00000000-0000-4000-8000-0000000000ba', '${BAZAAR_STORE.slug}', ARRAY['en','ar'], 'en', 'bazaar', now(), now(), now(), now());
INSERT INTO products (id, store_id, slug, title, description, featured, published_at, created_at, updated_at) VALUES
  ('0a1b2e01-0000-4000-8000-000000000001', '${BAZAAR_STORE.id}', 'test-lamp', '{"en":"Test lamp","ar":"لمبة اختبار"}', '{"en":"","ar":""}', true, now() - interval '2 hours', now(), now()),
  ('0a1b2e02-0000-4000-8000-000000000001', '${BAZAAR_STORE.id}', 'test-shirt', '{"en":"Test shirt","ar":"قميص اختبار"}', '{"en":"","ar":""}', false, now() - interval '1 hour', now(), now());
INSERT INTO product_options (id, product_id, position, name) VALUES ('00000000-0000-4000-8000-000000000395', '0a1b2e02-0000-4000-8000-000000000001', 0, '{"en":"Size","ar":"المقاس"}');
INSERT INTO product_option_values (id, option_id, position, label) VALUES
  ('00000000-0000-4000-8000-000000000396', '00000000-0000-4000-8000-000000000395', 0, '{"en":"Small","ar":"صغير"}'),
  ('00000000-0000-4000-8000-000000000397', '00000000-0000-4000-8000-000000000395', 1, '{"en":"Large","ar":"كبير"}');
INSERT INTO product_variants (id, product_id, store_id, combination, price, sale_price, cost, stock, position, created_at, updated_at) VALUES
  ('0a1b2e01-0000-4000-8000-0000000000a1', '0a1b2e01-0000-4000-8000-000000000001', '${BAZAAR_STORE.id}', '', 15000, NULL, NULL, 9, 0, now(), now()),
  ('0a1b2e02-0000-4000-8000-0000000000a1', '0a1b2e02-0000-4000-8000-000000000001', '${BAZAAR_STORE.id}', '00000000-0000-4000-8000-000000000396', 30000, NULL, NULL, 9, 0, now(), now()),
  ('0a1b2e02-0000-4000-8000-0000000000a2', '0a1b2e02-0000-4000-8000-000000000001', '${BAZAAR_STORE.id}', '00000000-0000-4000-8000-000000000397', 35000, NULL, NULL, 1, 1, now(), now());
INSERT INTO product_variant_values (variant_id, option_id, value_id) VALUES
  ('0a1b2e02-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000395', '00000000-0000-4000-8000-000000000396'),
  ('0a1b2e02-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000395', '00000000-0000-4000-8000-000000000397');
INSERT INTO product_buyer_fields (id, product_id, position, label, required, max_length) VALUES
  ('00000000-0000-4000-8000-000000000399', '0a1b2e02-0000-4000-8000-000000000001', 0, '{"en":"Name to print","ar":"الاسم المطبوع"}', true, 40);
INSERT INTO shipping_ways (id, store_id, kind, position, name, price, free_over, zones, delivery_time, pickup_address, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000398', '${BAZAAR_STORE.id}', 'pickup', 0, '{"en":"Pick up","ar":"استلام"}', 0, NULL, ARRAY[]::text[], '{"en":"","ar":""}', '{"en":"Test shop, 10 Test Street","ar":"متجر الاختبار"}', now(), now());
COMMIT;`;

export default async function globalSetup(): Promise<void> {
  const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
  await resetE2eStores(stores);
  runSql(stores, TWO_STORES);
}
