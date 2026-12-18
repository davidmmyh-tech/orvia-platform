import { z } from "zod";
import { amountText, parseAmount } from "../../shared/money";
import type { AddOnPriceSetting, SetAddOnPricesBody } from "../../shared/packages.service";

/**
 * Add-on prices (billing/add-ons-and-credits.md): one unit price per feature and region, typed as
 * the final amount; empty is not sold there. And the credits in one pack. Pure; the API checks the same.
 */

/** Sold once and kept. An extra workspace is a renewing line (billing/renewing-lines.md), priced apart. */
export const ADD_ON_FEATURES = ["users", "aiCredits"] as const;
/** Renewing lines (billing/renewing-lines.md): priced per month, charged for the plan's own period. */
export const LINE_FEATURES = ["workspaces", "websites"] as const;
export const REGIONS = ["egypt", "global"] as const;
const MAX_PRICE = 100_000_000;
const MAX_PACK_SIZE = 1_000_000;

const cell = z
  .string()
  .trim()
  .refine((text) => {
    if (text === "") return true;
    const amount = parseAmount(text);
    return amount !== null && amount >= 1 && amount <= MAX_PRICE;
  }, "Enter an amount above 0, like 99 or 2.50.");
const row = z.object({ egypt: cell, global: cell });

export const addOnPricesSchema = z
  .object({
    users: row,
    aiCredits: row,
    packSize: z.string().trim(),
    lines: z.object({ workspaces: row, websites: row }),
  })
  .superRefine((value, ctx) => {
    const priced = value.aiCredits.egypt !== "" || value.aiCredits.global !== "";
    if (value.packSize === "") {
      if (priced)
        ctx.addIssue({
          code: "custom",
          path: ["packSize"],
          message: "A pack with a price needs its size.",
        });
      return;
    }
    const size = Number(value.packSize);
    if (!/^\d{1,7}$/.test(value.packSize) || size < 1 || size > MAX_PACK_SIZE)
      ctx.addIssue({
        code: "custom",
        path: ["packSize"],
        message: `Use a whole number from 1 to ${MAX_PACK_SIZE.toLocaleString("en")}.`,
      });
  });
export type AddOnPricesValues = z.infer<typeof addOnPricesSchema>;

const text = (amount: number | null) => (amount === null ? "" : amountText(amount));
const amount = (value: string) => (value === "" ? null : parseAmount(value));

export const EMPTY_VALUES: AddOnPricesValues = {
  users: { egypt: "", global: "" },
  aiCredits: { egypt: "", global: "" },
  packSize: "",
  lines: { workspaces: { egypt: "", global: "" }, websites: { egypt: "", global: "" } },
};

export const toValues = (s: AddOnPriceSetting): AddOnPricesValues => ({
  users: { egypt: text(s.prices.users.egypt), global: text(s.prices.users.global) },
  aiCredits: { egypt: text(s.prices.aiCredits.egypt), global: text(s.prices.aiCredits.global) },
  packSize: s.creditPackSize === null ? "" : String(s.creditPackSize),
  lines: Object.fromEntries(
    LINE_FEATURES.map((f) => [
      f,
      { egypt: text(s.linePrices[f].egypt), global: text(s.linePrices[f].global) },
    ]),
  ) as AddOnPricesValues["lines"],
});

export const toRequest = (revision: number, v: AddOnPricesValues): SetAddOnPricesBody => ({
  revision,
  prices: Object.fromEntries(
    ADD_ON_FEATURES.map((f) => [f, { egypt: amount(v[f].egypt), global: amount(v[f].global) }]),
  ) as SetAddOnPricesBody["prices"],
  creditPackSize: v.packSize === "" ? null : Number(v.packSize),
  linePrices: Object.fromEntries(
    LINE_FEATURES.map((f) => [
      f,
      { egypt: amount(v.lines[f].egypt), global: amount(v.lines[f].global) },
    ]),
  ) as NonNullable<SetAddOnPricesBody["linePrices"]>,
});
