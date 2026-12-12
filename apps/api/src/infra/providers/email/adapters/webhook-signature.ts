import { createHmac, timingSafeEqual } from "node:crypto";
import { ProviderRejected } from "../../provider-error";
import { EmailErrorCode, type IncomingWebhook } from "../email-provider.port";

/**
 * Webhook signatures as Resend sends them (Svix: https://docs.svix.com/receiving/verifying-payloads/how).
 * The simulator signs the same way, so both adapters share the checks.
 *
 * Signed content: `<svix-id>.<svix-timestamp>.<raw body>`, HMAC-SHA256 with the secret's bytes
 * (base64 after `whsec_`). `svix-signature` holds one or more `v1,<base64>` separated by spaces.
 */
export const WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

const keyOf = (secret: string) => Buffer.from(secret.replace(/^whsec_/, ""), "base64");
const signatureOf = (secret: string, id: string, timestamp: string, body: Buffer) =>
  createHmac("sha256", keyOf(secret)).update(`${id}.${timestamp}.`).update(body).digest();

const refused = () => new ProviderRejected(EmailErrorCode.webhookRefused);

/** Returns the event id (`svix-id`) when the request is signed with the secret and recent; throws otherwise. */
export function verifyWebhookSignature(request: IncomingWebhook, secret: string | undefined, now: number): string {
  const id = request.headers["svix-id"];
  const timestamp = request.headers["svix-timestamp"];
  const header = request.headers["svix-signature"];
  if (!secret || !id || !timestamp || !header || !/^\d{1,12}$/.test(timestamp)) throw refused();
  if (Math.abs(now - Number(timestamp) * 1000) > WEBHOOK_TOLERANCE_MS) throw refused();

  const expected = signatureOf(secret, id, timestamp, request.rawBody);
  const matches = header.split(" ").some((entry) => {
    const [version, value] = entry.split(",");
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!matches) throw refused();
  return id;
}

/** Signs a body as the provider would: for the simulator and tests. */
export function signWebhook(body: string, secret: string, id: string, now: number): IncomingWebhook {
  const timestamp = String(Math.floor(now / 1000));
  const rawBody = Buffer.from(body);
  return {
    rawBody,
    headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${signatureOf(secret, id, timestamp, rawBody).toString("base64")}`, "content-type": "application/json" },
  };
}

/** Parses JSON or refuses: a signed but unreadable body is the provider's bug, not ours to guess. */
export function parseWebhookBody(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw refused();
  }
}

const isEmail = (value: unknown): value is string => typeof value === "string" && value.includes("@");

/** The recipients a payload names, ignoring anything that is not an address. */
export const recipientsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter(isEmail) : isEmail(value) ? [value] : []);
