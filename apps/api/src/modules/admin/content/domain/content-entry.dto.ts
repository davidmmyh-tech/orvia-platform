import { ApiProperty } from "@nestjs/swagger";
import { type ContentKey, contentKeys } from "@orvia/content/schemas";
import type { Prisma } from "../../../../generated/prisma/client";

const CONTENT_DESCRIPTION =
  "The entry's content in its @orvia/content shape (LandingContent, Pricing, ContactPage or LegalDocument), both languages in each text.";

/** An entry as the CMS list shows it. */
export class ContentEntrySummaryDto {
  @ApiProperty({ enum: contentKeys, enumName: "ContentKey", example: "landing" })
  key: ContentKey;

  @ApiProperty({ description: "Goes up by one on every save. Send it back as baseVersion on the next save.", example: 3, minimum: 1 })
  draftVersion: number;

  @ApiProperty({ description: "ISO 8601 UTC.", example: "2026-12-10T09:30:00.000Z" })
  draftUpdatedAt: string;

  @ApiProperty({ description: "Who saved the draft last. Null when seeded on the server.", example: "Test Editor", nullable: true, type: String })
  draftUpdatedByName: string | null;

  @ApiProperty({ description: "Latest published version; null before the first publish.", example: 2, nullable: true, type: Number })
  publishedVersion: number | null;

  @ApiProperty({ description: "When the latest version was published, ISO 8601 UTC.", example: "2026-12-10T09:31:00.000Z", nullable: true, type: String })
  publishedAt: string | null;

  @ApiProperty({ description: "True when the draft differs from what is published.", example: false })
  hasUnpublishedChanges: boolean;
}

/** An entry with its draft, for the editor. */
export class ContentEntryDto extends ContentEntrySummaryDto {
  @ApiProperty({ description: CONTENT_DESCRIPTION, type: "object", additionalProperties: true })
  draft: Record<string, unknown>;
}

export type EntryRow = Prisma.ContentEntryGetPayload<{
  include: { draftUpdatedBy: { select: { displayName: true } }; versions: { select: { publishedAt: true } } };
}>;

/** Include for toEntrySummary: the saver's name and the latest version's time. */
export const entryInclude = {
  draftUpdatedBy: { select: { displayName: true } },
  versions: { select: { publishedAt: true }, orderBy: { version: "desc" }, take: 1 },
} as const satisfies Prisma.ContentEntryInclude;

export function toEntrySummary(entry: EntryRow): ContentEntrySummaryDto {
  return {
    key: entry.key as ContentKey,
    draftVersion: entry.draftVersion,
    draftUpdatedAt: entry.draftUpdatedAt.toISOString(),
    draftUpdatedByName: entry.draftUpdatedBy?.displayName ?? null,
    publishedVersion: entry.publishedVersion,
    publishedAt: entry.versions[0]?.publishedAt.toISOString() ?? null,
    hasUnpublishedChanges: entry.publishedDraftVersion !== entry.draftVersion,
  };
}

export function toEntry(entry: EntryRow): ContentEntryDto {
  return { ...toEntrySummary(entry), draft: entry.draft as Record<string, unknown> };
}

/** A published version in the history. */
export class ContentVersionDto {
  @ApiProperty({ example: 2, minimum: 1 })
  version: number;

  @ApiProperty({ description: "ISO 8601 UTC.", example: "2026-12-10T09:31:00.000Z" })
  publishedAt: string;

  @ApiProperty({ description: "Who published it. Null when seeded on the server.", example: "Test Editor", nullable: true, type: String })
  publishedByName: string | null;

  @ApiProperty({ description: "For a rollback: the version it copies.", example: null, nullable: true, type: Number })
  rolledBackFrom: number | null;

  @ApiProperty({ description: "True for the version the landing shows.", example: true })
  live: boolean;
}

/** The latest published version of every entry, as the landing build reads it. */
export class PublishedContentDto {
  @ApiProperty({ description: "LandingContent.", type: "object", additionalProperties: true })
  landing: Record<string, unknown>;

  @ApiProperty({ description: "Pricing.", type: "object", additionalProperties: true })
  pricing: Record<string, unknown>;

  @ApiProperty({ description: "ContactPage.", type: "object", additionalProperties: true })
  contact: Record<string, unknown>;

  @ApiProperty({ name: "legal.privacy", description: "LegalDocument.", type: "object", additionalProperties: true })
  "legal.privacy": Record<string, unknown>;

  @ApiProperty({ name: "legal.terms", description: "LegalDocument.", type: "object", additionalProperties: true })
  "legal.terms": Record<string, unknown>;
}
