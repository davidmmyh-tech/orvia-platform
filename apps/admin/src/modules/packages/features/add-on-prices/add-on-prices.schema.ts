import { z } from "zod";
import { amountText, parseAmount } from "../../shared/money";
import type { AddOnPriceSetting, SetAddOnPricesBody } from "../../shared/packages.service";

/**
 * Add-on prices (billing/add-ons-and-credits.md): one unit price per feature, typed as the final
 * amount in EGP; empty is not sold. And the credits in one pack. Pure; the API checks the same.
 */

/** Sold once and kept. An extra workspace is a renewing line (billing/renewing-lines.md), priced apart. */
export const ADD_ON_FEATURES = ["users", "aiCredits"] as const;
/** Renewing lines (billing/renewing-lines.md): priced per month, charged for the plan's own period. */
export const LINE_FEATURES = ["workspaces", "websites"] as const;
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

export const addOnPricesSchema = z
  .object({
    users: cell,
    aiCredits: cell,
    packSize: z.string().trim(),
    lines: z.object({ workspaces: cell, websites: cell }),
  })
  .superRefine((value, ctx) => {
    const priced = value.aiCredits !== "";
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

export const EMPTY_VALUES: AddOnPricesValues = { users: "", aiCredits: "", packSize: "", lines: { workspaces: "", websites: "" } };

export const toValues = (s: AddOnPriceSetting): AddOnPricesValues => ({
  users: text(s.prices.users),
  aiCredits: text(s.prices.aiCredits),
  packSize: s.creditPackSize === null ? "" : String(s.creditPackSize),
  lines: { workspaces: text(s.linePrices.workspaces), websites: text(s.linePrices.websites) },
});

export const toRequest = (revision: number, v: AddOnPricesValues): SetAddOnPricesBody => ({
  revision,
  prices: { users: amount(v.users), aiCredits: amount(v.aiCredits) },
  creditPackSize: v.packSize === "" ? null : Number(v.packSize),
  linePrices: { workspaces: amount(v.lines.workspaces), websites: amount(v.lines.websites) },
});
