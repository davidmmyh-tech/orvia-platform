import type { PrismaService } from "@/infra/database/prisma.service";

/** A store's four policies, written in both languages: what publishing asks for last (docs/features/sites/templates.md). Fake text. */
export const WRITTEN_POLICIES = Object.fromEntries(["returns", "shipping", "privacy", "terms"].map((key) => [key, { en: `Test ${key} policy.`, ar: `سياسة اختبار: ${key}.` }]));

/** Writes the policies straight into the store, for a test that is about something else. */
export async function writePolicies(prisma: PrismaService, storeId: string): Promise<void> {
  await prisma.store.update({ where: { id: storeId }, data: { siteContent: { policies: WRITTEN_POLICIES } } });
}
