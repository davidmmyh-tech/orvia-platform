import { pageCss } from "../kit/custom-page-css.ts";

/** How a custom page looks in Essential before it has a style of its own: the platform's sheet as it is. The store's page and the page editor's canvas use this same one. */
export const ESSENTIAL_PAGE_CSS = pageCss();
