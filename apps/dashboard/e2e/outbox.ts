import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type TestInfo } from "@playwright/test";
import { OUTBOX_DIR } from "./env";

/** One email as the simulated provider writes it. */
type SentEmail = { to: string; subject: string; template: string; text: string; html: string };

function sent(): SentEmail[] {
  let files: string[];
  try {
    files = readdirSync(OUTBOX_DIR).filter((name) => name.endsWith(".json"));
  } catch {
    return [];
  }
  return files.map((name) => JSON.parse(readFileSync(join(OUTBOX_DIR, name), "utf8")) as SentEmail);
}

/**
 * Waits for the worker to send `template` to `to`, and returns it.
 * Each test uses its own addresses (uniqueEmail), so the first match is the test's own.
 */
export async function emailTo(to: string, template: string): Promise<SentEmail> {
  let email: SentEmail | undefined;
  await expect
    .poll(() => (email = sent().find((e) => e.to === to && e.template === template)), { message: `${template} email to ${to}`, timeout: 15_000 })
    .toBeDefined();
  return email!;
}

/** The dashboard link (with its token) an email holds. */
export function linkIn(email: SentEmail): string {
  const link = /https?:\/\/\S+#token=[\w-]+/.exec(email.text)?.[0];
  if (!link) throw new Error(`No link in the ${email.template} email`);
  return link;
}

/** An address no other test uses, so emails, quotas and sign-in limits never mix between tests. */
export function uniqueEmail(testInfo: TestInfo, name: string): string {
  return `${name}-${testInfo.testId}-r${testInfo.retry}@example.test`;
}
