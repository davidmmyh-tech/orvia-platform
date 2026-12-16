import { createHmac, timingSafeEqual } from "node:crypto";
import { ProviderRejected } from "../../provider-error";
import { SocialErrorCode, type SocialWebhookRequest } from "../social.port";

/**
 * Webhook signatures in the Standard Webhooks form (https://www.standardwebhooks.com), which the
 * social adapters share; the simulator signs the same way.
 *
 * Signed content: `<webhook-id>.<webhook-timestamp>.<raw body>`, HMAC-SHA256. The key is the
 * base64 bytes after `whsec_`, or the secret's UTF-8 bytes when it has no such prefix.
 * `webhook-signature` holds one or more `v1,<base64>` separated by spaces.
 */
export const SOCIAL_WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

const keyOf = (secret: string) => (secret.startsWith("whsec_") ? Buffer.from(secret.slice(6), "base64") : Buffer.from(secret, "utf8"));
const signatureOf = (secret: string, id: string, timestamp: string, body: Buffer) => createHmac("sha256", keyOf(secret)).update(`${id}.${timestamp}.`).update(body).digest();

const refused = () => new ProviderRejected(SocialErrorCode.webhookRefused);

/** Returns the event id (`webhook-id`) when the request is signed with the secret and recent; throws otherwise. */
export function verifyStandardWebhook(request: SocialWebhookRequest, secret: string | undefined, now: number): string {
  const id = request.headers["webhook-id"];
  const timestamp = request.headers["webhook-timestamp"];
  const header = request.headers["webhook-signature"];
  if (!secret || !id || !timestamp || !header || !/^\d{1,12}$/.test(timestamp)) throw refused();
  if (Math.abs(now - Number(timestamp) * 1000) > SOCIAL_WEBHOOK_TOLERANCE_MS) throw refused();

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

/** Signs a body as a provider would: for the simulator and tests. */
export function signStandardWebhook(body: string, secret: string, id: string, now: number): SocialWebhookRequest {
  const timestamp = String(Math.floor(now / 1000));
  const rawBody = Buffer.from(body);
  return {
    rawBody,
    headers: { "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": `v1,${signatureOf(secret, id, timestamp, rawBody).toString("base64")}`, "content-type": "application/json" },
  };
}

/** Parses JSON or refuses: a signed but unreadable body is the provider's bug, not ours to guess. */
export function parseSocialWebhookBody(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw refused();
  }
}
