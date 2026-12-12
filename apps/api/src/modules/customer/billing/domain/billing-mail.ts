import { Injectable } from "@nestjs/common";
import type { Locale } from "../../../../generated/prisma/enums";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { DashboardLinks } from "../../auth/auth.module";
import { type EmailMessage, Notifications } from "../../notifications/notifications.module";

export interface Owner {
  id: string;
  name: string;
  email: string;
  locale: Locale;
}

/** A name stored in both languages, as on a package version. */
export type Localized = { en: string; ar: string };

/** Billing emails go to the account's owner, who pays (subscriptions-and-payments.md, Emails). */
@Injectable()
export class BillingMail {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: Notifications,
    readonly links: DashboardLinks,
  ) {}

  async ownerOf(accountId: string): Promise<Owner | null> {
    const member = await this.prisma.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { user: { select: { id: true, name: true, email: true, locale: true } } } });
    return member?.user ?? null;
  }

  /**
   * Sends one email to the owner. `build` gets the owner and their language; `key` names this one
   * email, so a job run twice sends it once.
   */
  async toOwner(accountId: string, key: string, build: (owner: Owner) => EmailMessage | null): Promise<void> {
    const owner = await this.ownerOf(accountId);
    if (!owner) return;
    const message = build(owner);
    if (message) await this.notifications.send(message, key);
  }
}

export const localized = (value: unknown, locale: Locale): string => {
  const names = value as Partial<Localized> | null;
  return names?.[locale] || names?.en || "";
};
