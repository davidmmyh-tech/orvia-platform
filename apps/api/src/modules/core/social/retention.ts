import type { PrismaService } from "@/infra/database/prisma.service";
import { age, custom, type CustomRule, moduleRules, withParent } from "@/infra/retention/retention-rule";

/** Days a channel's daily rows and audience readings are kept (docs/features/social-analytics.md, Data): 24 months. */
const ANALYTICS_KEEP_DAYS = 730;
/** Days the readings behind the Today view are kept. */
const READINGS_KEEP_DAYS = 8;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes the rows of a table kept by day once their day is older than ANALYTICS_KEEP_DAYS. These
 * tables are keyed by their owner and a day, with no id of their own for the runner's `age` rule
 * to batch by; a day's rows are few and go in one statement.
 */
const olderDays = (rule: Pick<CustomRule, "id" | "model" | "description">, rows: (prisma: PrismaService, before: Date) => { count: () => Promise<number>; remove: () => Promise<{ count: number }> }): CustomRule =>
  custom({
    ...rule,
    personalData: false,
    run: async (ctx) => {
      const found = rows(ctx.prisma, new Date(ctx.now.getTime() - ANALYTICS_KEEP_DAYS * DAY_MS));
      return { rowsDeleted: ctx.mode === "dry" ? await found.count() : (await found.remove()).count, rowsAnonymised: 0 };
    },
  });

/** A workspace's connected social accounts (docs/features/social-publishing.md) and what is read of their channels (docs/features/social-analytics.md). */
export const socialRules = moduleRules("social", [
  withParent({
    id: "social.accounts",
    model: "SocialAccount",
    parent: "Workspace",
    personalData: true,
    description: "A workspace's connected social accounts (the channel, the account's handle and name) are deleted with the workspace, or one at a time when a person disconnects one, which also removes it at the social provider. When the person who connected one is deleted, it stays connected without them.",
  }),
  withParent({
    id: "social.channel_posts",
    model: "ChannelPost",
    parent: "SocialAccount",
    personalData: true,
    description: "The posts read from a connected channel (their text, link and numbers) are deleted with the connected account: when a person disconnects it or connects another in its place, or with the workspace. The pictures copied from the channel are deleted with them.",
  }),
  olderDays({ id: "social.channel_post_days", model: "ChannelPostDay", description: "A post's numbers by day are deleted 24 months after their day, or earlier with their post." }, (prisma, before) => {
    const where = { day: { lt: before } };
    return { count: () => prisma.channelPostDay.count({ where }), remove: () => prisma.channelPostDay.deleteMany({ where }) };
  }),
  olderDays({ id: "social.channel_days", model: "ChannelDay", description: "A channel's numbers by day (followers, reach, interactions) are deleted 24 months after their day, or earlier with the connected account." }, (prisma, before) => {
    const where = { day: { lt: before } };
    return { count: () => prisma.channelDay.count({ where }), remove: () => prisma.channelDay.deleteMany({ where }) };
  }),
  olderDays(
    { id: "social.channel_audience", model: "ChannelAudience", description: "The weekly readings of a channel's audience (shares by age, gender, country and city, never a person) are deleted 24 months after they were read, or earlier with the connected account." },
    (prisma, before) => {
      const where = { readOn: { lt: before } };
      return { count: () => prisma.channelAudience.count({ where }), remove: () => prisma.channelAudience.deleteMany({ where }) };
    },
  ),
  age({
    id: "social.channel_readings",
    model: "ChannelReading",
    field: "at",
    days: READINGS_KEEP_DAYS,
    personalData: false,
    description: "The readings of a channel's numbers through a day, which the Today view draws, are deleted 8 days after they were read.",
  }),
]);
