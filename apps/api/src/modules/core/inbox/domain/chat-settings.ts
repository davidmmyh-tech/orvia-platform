import { HttpStatus, Injectable } from "@nestjs/common";
import { chatHoursSchema, DEFAULT_CHAT_HOURS, readChatHours, storeTimeZone, withinHours, type ChatHours } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { STORE_COUNTRY } from "@/modules/core/commerce/commerce.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { type StoreScope, StoreChanges, Stores } from "@/modules/core/sites/sites.module";
import type { ChatSettingsDto, SaveChatSettingsDto } from "./chat.dto";
import { InboxEvent } from "./inbox.events";

const storeNotSetUp = () => new AppException(ErrorCode.store_not_set_up, HttpStatus.CONFLICT, "The workspace has no store yet");

export type ChatState = "off" | "open" | "away";

/**
 * A store's live chat settings (docs/features/sites/messages.md): whether the bubble shows, and
 * its hours in the store's time zone. The API is the one to say whether the chat is open now;
 * the bubble draws the hours it is handed. Changing them is the owner's and admins', audited.
 */
@Injectable()
export class ChatSettings {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly stores: Stores,
    private readonly changes: StoreChanges,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ChatSettings.name);
  }

  readonly timeZone = storeTimeZone(STORE_COUNTRY);

  async read(workspaceId: string): Promise<ChatSettingsDto> {
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { chatSettings: { select: { enabled: true, hours: true } } } });
    if (!store) throw storeNotSetUp();
    return { enabled: store.chatSettings?.enabled ?? false, hours: store.chatSettings ? readChatHours(store.chatSettings.hours) : DEFAULT_CHAT_HOURS, timeZone: this.timeZone };
  }

  async save(workspaceId: string, input: SaveChatSettingsDto, actorId: string): Promise<ChatSettingsDto> {
    const hours = chatHoursSchema.safeParse(input.hours);
    if (!hours.success) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "hours", rule: "invalid" }]);
    const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { id: true, slug: true, chatSettings: { select: { enabled: true, hours: true } } } });
    if (!store) throw storeNotSetUp();
    const now = this.clock.now();
    const before = { enabled: store.chatSettings?.enabled ?? false, hours: store.chatSettings ? readChatHours(store.chatSettings.hours) : DEFAULT_CHAT_HOURS };
    const after = { enabled: input.enabled, hours: hours.data };
    if (JSON.stringify(before) === JSON.stringify(after)) return { ...after, timeZone: this.timeZone };
    const sent = await this.prisma.$transaction(async (tx) => {
      await tx.storeChatSettings.upsert({
        where: { storeId: store.id },
        create: { storeId: store.id, enabled: after.enabled, hours: after.hours, updatedAt: now, updatedById: actorId },
        update: { enabled: after.enabled, hours: after.hours, updatedAt: now, updatedById: actorId },
      });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.storeChatSettingsChanged, target: { type: AuditTarget.store, id: store.id }, before: { enabled: before.enabled, hours: JSON.stringify(before.hours) }, after: { enabled: after.enabled, hours: JSON.stringify(after.hours), workspaceId } }, tx);
      // The store's pages draw the bubble from what they keep: they forget it now.
      return this.changes.write(tx, store.id, { slugs: [store.slug] });
    });
    await this.changes.send([sent]);
    this.logger.info({ event: InboxEvent.chatSettingsChanged, storeId: store.id, enabled: after.enabled, actorId }, "Store chat settings changed");
    return { ...after, timeZone: this.timeZone };
  }

  /** The bubble's settings, for a store's pages: null when there is no bubble (the flag, the switch, a store that is not public). */
  async forStore(scope: StoreScope): Promise<{ hours: ChatHours } | null> {
    if (!(await this.flags.isEnabled("store_messages"))) return null;
    const settings = await this.prisma.storeChatSettings.findUnique({ where: { storeId: scope.storeId }, select: { enabled: true, hours: true } });
    if (!settings?.enabled || !(await this.stores.isPublic(scope))) return null;
    return { hours: readChatHours(settings.hours) };
  }

  /** Off, open (within hours) or away, now. */
  async stateOf(scope: StoreScope): Promise<{ state: ChatState; hours: ChatHours | null }> {
    const settings = await this.forStore(scope);
    if (!settings) return { state: "off", hours: null };
    return { state: withinHours(settings.hours, this.clock.now(), this.timeZone) ? "open" : "away", hours: settings.hours };
  }
}
