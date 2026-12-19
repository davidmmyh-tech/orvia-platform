/**
 * The new product form's rules. Mirrors the API's `CreateProductDto`: a title of up to 120
 * characters (`TITLE_MAX`), in at least one language; the API checks again.
 */
import { z } from "zod";

export const TITLE_MAX = 120;
const title = z.string().trim().max(TITLE_MAX, { error: "validation.tooLong" });

export const newProductSchema = z.object({ en: title, ar: title }).refine((values) => values.en !== "" || values.ar !== "", { path: ["root"], error: "catalog.new.titleRequired" });
export type NewProductValues = z.infer<typeof newProductSchema>;
export const NEW_PRODUCT: NewProductValues = { en: "", ar: "" };
