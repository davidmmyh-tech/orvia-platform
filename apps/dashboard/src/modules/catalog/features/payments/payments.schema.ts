import { z } from "zod";
import { requiredText } from "@/lib/form/fields";
import type { OfferedGateway } from "../../shared/catalog.service";

/** Mirrors the API's GATEWAY_KEY_MAX (online-payment-rules.ts); the API still checks. */
export const GATEWAY_KEY_MAX = 500;

export type KeyValues = Record<string, string>;

/** Each of the gateway's keys is asked for, none empty, none too long. */
export function keysSchema(gateway: OfferedGateway) {
  return z.object(Object.fromEntries(gateway.keyFields.map((field) => [field.name, requiredText(GATEWAY_KEY_MAX)])));
}

/** Empty fields to start: a secret is never shown again, so changing keys means typing them all. */
export function keyValues(gateway: OfferedGateway): KeyValues {
  return Object.fromEntries(gateway.keyFields.map((field) => [field.name, ""]));
}

export function toKeysBody(gateway: OfferedGateway, values: KeyValues): Record<string, string> {
  return Object.fromEntries(gateway.keyFields.map((field) => [field.name, (values[field.name] ?? "").trim()]));
}
