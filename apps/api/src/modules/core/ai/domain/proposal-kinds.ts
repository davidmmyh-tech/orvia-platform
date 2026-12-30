import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import type { Drop } from "./dropped-rules";
import type { ProposalKindInfo, SharedText } from "./proposal-rules";

/** Who confirms, and where: the chat it was proposed in. */
export interface ProposalAsk {
  caller: Membership;
  userId: string;
  workspaceId: string;
  conversationId: string;
}

/** What a card says before it is confirmed. `no_social_account`: its posts have no connected channel to go out on. `pictures_without_product`: no photo of the product was sent, so its pictures will not show it. `some_products_without_photo`: the campaign is about several products and some have no photo, so no picture shows those. `changes_approved`: it changes a campaign already approved, and posts it writes again come off the calendar. `joins_campaign`: its tasks are added to the campaign its chat already has. */
export const PROPOSAL_NOTES = ["no_social_account", "pictures_without_product", "some_products_without_photo", "changes_approved", "joins_campaign"] as const;
export type ProposalNote = (typeof PROPOSAL_NOTES)[number];
/** The notes that still hold once the work started, and are said on the card for as long as they are true: the posts are planned, and still have nowhere to go out. The others are only about what confirming will make. */
export const NOTES_AFTER_START: readonly ProposalNote[] = ["no_social_account"];

/** What confirming made, for the way there: the kind of thing, and its id when it has one. */
export interface ProposalResult {
  target: "campaign" | "product_drafts" | "product_work" | "video_work" | "site_fill" | "page";
  id: string | null;
  /** Every id it made, when it made more than one (a draft per product), the first one `id`. Left out: only `id`. */
  ids?: string[];
}

/**
 * One kind of work the Team chat can hand over (docs/features/ai-and-chat.md, Proposals): a role's
 * hand-off. Registered by the module that does the work: its schema says what an item of the work
 * holds, and confirming goes through that module's own services, so every rule, gate and charge
 * stays theirs. The AI module knows no other module's work: a proposal is a work of such items
 * (work-rules.ts), and any mix of kinds may stand in one.
 */
export interface ProposalKind<T = unknown> extends ProposalKindInfo {
  schema: z.ZodType<T>;
  /**
   * What the model is told of the kind in one workspace, in place of `about`, for a kind whose
   * work depends on what that workspace can do now (a campaign's plan gives work only to the roles
   * that can work there). So nothing is proposed that confirming would refuse.
   */
  aboutFor?(workspaceId: string): Promise<string>;
  /** The texts it shares, as they are said in one workspace, in place of `shared`: for one that depends on what can be made now (a video's sound). */
  sharedFor?(workspaceId: string): Promise<readonly SharedText[]>;
  /**
   * Other words for this kind that can mean nothing else: the name of a role whose only work
   * handed over by itself this is ("video" for `video_work`). Refused at registration when another
   * kind has the word. A role whose work several kinds hand over has none.
   */
  aliases?: readonly string[];
  /** The roles whose work is a part inside this item and never an item of its own (a campaign's tasks), so an item named after one is put right by saying where it goes. */
  holds?: readonly string[];
  /**
   * What was written, before it is read, with what can be known for certain put right: a product
   * named by its exact name in place of its id. `help`: what the model needs to put the rest right
   * itself, or "". Never guesses.
   */
  prepare?(workspaceId: string, written: unknown): Promise<{ written: unknown; help: string }>;
  /** Tells every part of what was written that reading it leaves out (`schema`, `keepPictures`): a scene with nothing to start from, a price with no product. */
  dropped?(written: unknown, sent: ReadonlySet<string>, drop: Drop, made: ReadonlySet<string>): void;
  /**
   * For a kind whose proposal names pictures. What the Team chat wrote is held to the pictures the
   * person sent in this chat (`sent`, their file ids): the proposal with only those, or null when
   * it cannot stand without the rest. So a picture is never made up, and never another chat's.
   * `made`: the pictures the team made in this chat and the person approved (`ProposalKinds.made`),
   * for a kind that may use those too; what must start from the person's own photos ignores it.
   */
  keepPictures?(payload: T, sent: ReadonlySet<string>, made: ReadonlySet<string>): T | null;
  /** The role of the team that does it (a role id of core/team), for the card: who the item is handed to. */
  role(payload: T): string;
  /**
   * The kinds this item is never handed over beside: it is work made on its own (a 3D model beside
   * a campaign). In a work that holds one of them the item is left out, and the person is told.
   */
  apartFrom?(payload: T): readonly string[];
  /** A work holds one of it at most: a second item of this kind is dropped. */
  once?: boolean;
  /**
   * What the person should know before confirming, as keys the apps word (`ProposalNote`): what
   * confirming will not do by itself. Asked each time the proposal is shown: for an item still to
   * start, every note; for one that `started`, only those that still hold then (`NOTES_AFTER_START`).
   */
  notes?(at: { workspaceId: string; conversationId: string; started: boolean }, payload: T): Promise<ProposalNote[]>;
  /** Only the account's owner and admins confirm it (the same rule as the page it is asked from), and so a work that holds one. */
  managersOnly?: boolean;
  /** What the model is told, with every reply in a chat, of the work of this kind that chat already led to and how to change it; "" for none. */
  standing?(workspaceId: string, conversationId: string): Promise<string>;
  /**
   * The ids of the work this chat already led to that confirming this item takes the place of: a
   * task of its campaign that it changes, a draft it asks for again. Their cards say a change
   * waits, and are not approved until the person answers it. Only work that can still be changed;
   * left out, or none: the item adds to what there is.
   */
  replaces?(workspaceId: string, conversationId: string, payload: T): Promise<string[]>;
  /** The pictures that work made for this chat and the person approved, by file id: the same ones `standing` names. */
  made?(workspaceId: string, conversationId: string): Promise<string[]>;
  /** Whether it can be proposed now (its flags are on). Off, the model is not told of it. */
  offered(): Promise<boolean>;
  /** Does the work. Throws the service's own refusals (`AppException`), which the card shows on its item. */
  confirm(ask: ProposalAsk, payload: T): Promise<ProposalResult>;
}

/** Every kind of work that can be proposed, by its kind. */
@Injectable()
export class ProposalKinds {
  private readonly kinds = new Map<string, ProposalKind>();

  /** Throws at start when two kinds could be meant by one word. */
  register<T>(kind: ProposalKind<T>): void {
    const words = (each: Pick<ProposalKind, "kind" | "aliases">) => [each.kind, ...(each.aliases ?? [])];
    for (const other of this.kinds.values()) for (const word of words(kind)) if (words(other).includes(word)) throw new Error(`Two kinds of work are named "${word}"`);
    this.kinds.set(kind.kind, kind as ProposalKind);
  }

  of(kind: string): ProposalKind | null {
    return this.kinds.get(kind) ?? null;
  }

  /** What the model is told of the kinds that can be proposed now in a workspace: each kind's own words for it (`aboutFor`), else its fixed ones. */
  async told(workspaceId: string): Promise<ProposalKindInfo[]> {
    return Promise.all((await this.offered()).map(async (kind) => ({ kind: kind.kind, about: kind.aboutFor ? await kind.aboutFor(workspaceId) : kind.about, shared: kind.sharedFor ? await kind.sharedFor(workspaceId) : kind.shared })));
  }

  /** What the work a chat already led to is, in the words of each kind that says it (`standing`). */
  async standing(workspaceId: string, conversationId: string): Promise<string> {
    return (await Promise.all((await this.offered()).map((kind) => kind.standing?.(workspaceId, conversationId) ?? ""))).filter(Boolean).join("\n\n");
  }

  /** The pictures the team made for a chat and the person approved, from every kind that makes some (`made`). */
  async made(workspaceId: string, conversationId: string): Promise<Set<string>> {
    return new Set((await Promise.all((await this.offered()).map((kind) => kind.made?.(workspaceId, conversationId) ?? []))).flat());
  }

  /** The kinds that can be proposed now, in the order they were registered. */
  async offered(): Promise<ProposalKind[]> {
    const all = [...this.kinds.values()];
    const open = await Promise.all(all.map((kind) => kind.offered()));
    return all.filter((_, index) => open[index]);
  }
}
