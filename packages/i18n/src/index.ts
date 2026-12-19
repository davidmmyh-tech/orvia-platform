/**
 * UI strings for the dashboard and admin. Landing copy lives in @orvistra/content.
 * The API never returns display text: it returns keys and enums (errorCode, statuses),
 * and the apps turn them into English or Arabic here.
 *
 * Framework-free. React apps use `@orvistra/i18n/react`.
 */
export * from "./locale";
export * from "./messages";
export * from "./translate";
export * from "./catalogs";
