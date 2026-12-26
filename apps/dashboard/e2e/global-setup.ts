import { rmSync } from "node:fs";
import { resetE2eStores, runSql } from "@orvistra/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL, OUTBOX_DIR } from "./env";

/**
 * Every run starts from an empty install with sign-up open: the e2e database is migrated and
 * emptied, its Redis db flushed, the outbox emptied, and the `customer_signup` and `customer_invites`
 * flags turned on (they are off on a new install), add-ons open (`add_ons`) with test prices, chat
 * open (`ai_chat`) with test AI prices on the simulated model, workspace preparation open
 * (`workspace_brief`), the team open (`agents`) and making pictures and 3D models (`ai_media`) and videos (`ai_video`, both through the simulated provider), publishing to social channels on (`social_publishing`, through the simulated provider), and free
 * AI credits roomy enough for every journey: a new account is the free account (its owner, one workspace) until it subscribes.
 * Limits are always enforced.
 * Needs local services up (`pnpm services:up`); playwright.config.ts builds the API and the dashboard.
 */
/** One active package with its first version, written together: the database checks the current version exists. */
const TEST_PACKAGE = `BEGIN;
INSERT INTO packages (id, key, status, sort_order, current_version, created_at, published_at, card)
  VALUES ('00000000-0000-4000-8000-0000000000e1', 'e2e-starter', 'active', 1, 1, now(), now(),
  '{"features":[{"en":"Test feature","ar":"ميزة اختبار"}],"cta":{"en":"Start","ar":"ابدأ"},"highlighted":false}');
INSERT INTO package_versions (id, package_id, version, name, description, limits, created_at)
  VALUES ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000e1', 1,
  '{"en":"Test Starter","ar":"باقة الاختبار"}', '{"en":"A test package.","ar":"باقة اختبار."}',
  '{"users":{"unlimited":false,"max":3},"workspaces":{"unlimited":false,"max":1},"aiCredits":{"unlimited":false,"max":500},"storageMb":{"unlimited":false,"max":1024}}', now());
INSERT INTO package_prices (version_id, period, amount, currency) VALUES
  ('00000000-0000-4000-8000-0000000000e2', 'month_1', 34900, 'EGP');
COMMIT;`;

/**
 * Add-on prices (billing/add-ons-and-credits.md): test amounts, one person each; packs of 100 credits.
 * And the monthly prices of the renewing lines (billing/renewing-lines.md): an extra workspace, a website, a block of 500 extra credits.
 */
const TEST_ADD_ONS = `INSERT INTO add_on_settings (id, prices, credit_pack_size, line_prices, credit_block_size, updated_at) VALUES ('product',
  '{"users":9900,"workspaces":null,"aiCredits":4900}', 100,
  '{"workspaces":19900,"websites":9900,"aiCredits":14900}', 500, now());`;

/**
 * AI prices (ai-and-chat.md, Cost): $1 per million tokens both ways, one credit covers $0.0001; a daily cap of $50, so the gate is open.
 * A video's sound (videos.md, Sound) is made only by models staff chose: the simulated music and speech models, so a video has music and may have a voiceover.
 */
const TEST_AI = `INSERT INTO ai_settings (id, credit_micro_usd, daily_cap_micro_usd, music_model, speech_model, transcript_model, updated_at) VALUES ('product', 100, 50000000, 'simulated-music', 'simulated-speech', 'simulated-transcript', now());`;

/** The free account (billing/free-account.md): the AI credits each new account gets once, at activation. */
const TEST_FREE_ACCOUNT = `INSERT INTO free_account_settings (id, ai_credits, revision, updated_at) VALUES ('product', 100000, 1, now());`;

export default async function globalSetup(): Promise<void> {
  const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
  await resetE2eStores(stores);
  runSql(
    stores,
    `INSERT INTO feature_flags (key, enabled, updated_at) VALUES ('customer_signup', true, now()), ('storefront', true, now()), ('customer_invites', true, now()), ('customer_subscriptions', true, now()), ('add_ons', true, now()), ('ai_chat', true, now()), ('agents', true, now()), ('ai_media', true, now()), ('ai_video', true, now()), ('ai_feedback', true, now()), ('workspace_brief', true, now()), ('brand_assets', true, now()), ('social_publishing', true, now()), ('sites', true, now()), ('site_pages', true, now()), ('own_domains', true, now()), ('store_messages', true, now()), ('support_chat', true, now()), ('onboarding', true, now()), ('custom_designs', true, now());`,
  );
  runSql(stores, TEST_PACKAGE);
  runSql(stores, TEST_FREE_ACCOUNT);
  runSql(stores, TEST_ADD_ONS);
  runSql(stores, TEST_AI);
  rmSync(OUTBOX_DIR, { recursive: true, force: true });
}
