/**
 * Forms for the React apps (CLAUDE.md, "Frontend data and forms"): `useAppForm` with API errors
 * under their fields, and opt-in drafts. Needs react-hook-form; kept apart from the client so
 * the client stays framework-free.
 */
export { errorKeyOf, type FormMessageKey } from "./error-key";
export { type ErrorPlacement, placeServerError, type ServerErrorOptions } from "./server-errors";
export { type AppFormProps, type AppFormReturn, useAppForm } from "./use-app-form";
