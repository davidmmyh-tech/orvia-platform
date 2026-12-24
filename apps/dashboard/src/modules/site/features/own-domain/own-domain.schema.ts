/** The own domain form's rules, and what its card says. Pure. */
import { ApiError } from "@orvistra/api-client";
import { z } from "zod";
import type { ConnectedDomain, DomainStatus } from "../../shared/own-domain.service";

/** Mirrors the API's `DOMAIN_TYPED_MAX`. Whether it is a domain is the API's to say: it also takes a whole pasted address. */
const TYPED_MAX = 300;

export const domainSchema = z.object({
  hostname: z
    .string()
    .trim()
    .min(1, { error: "validation.required" })
    .max(TYPED_MAX, { error: "validation.tooLong" }),
});
export type DomainValues = z.infer<typeof domainSchema>;

export const STATUS_TONE = {
  unproved: "warn",
  connecting: "info",
  live: "ok",
  stopped: "bad",
} as const satisfies Record<DomainStatus, string>;

/** Why the API refused what was typed: its rule names the text (`domain.refused.*`). Null for any other error. */
export function refusalOf(error: unknown): "invalid" | "reserved" | null {
  if (!(error instanceof ApiError)) return null;
  const rule = error.details.find((detail) => detail.field === "hostname")?.rule;
  return rule === "invalid" || rule === "reserved" ? rule : null;
}

/** The one sentence on where the domain stands: what is in the way when something is, else its status. */
export function standingOf(domain: ConnectedDomain) {
  if (domain.problem === "taken" || domain.problem === "refused") return domain.problem;
  if (domain.status === "stopped") return "stopped" as const;
  if (domain.status === "live") return domain.inUse ? ("live" as const) : ("notInUse" as const);
  if (domain.status === "unproved") return "unproved" as const;
  return domain.problem === "securing" ? ("securing" as const) : ("connecting" as const);
}

/** A domain still on its way is asked about again while the page is open. */
export const isWaiting = (domain: ConnectedDomain | null | undefined): boolean =>
  domain?.status === "unproved" || domain?.status === "connecting";
